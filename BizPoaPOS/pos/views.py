import csv
import re
from datetime import timedelta
from decimal import Decimal

from PIL import Image
from django.contrib.auth import authenticate
from django.contrib.auth.models import User
from django.db import transaction
from django.db.models import Count, F, Q, Sum
from django.db.models.functions import TruncDate
from django.http import HttpResponse
from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.authtoken.models import Token
from rest_framework.decorators import action, api_view
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response

from .models import (
    Category,
    Customer,
    Expense,
    Loan,
    LoanRepayment,
    MpesaPayment,
    Product,
    Purchase,
    PurchaseItem,
    Sale,
    SaleItem,
    Shift,
    Shop,
    ShopSetting,
    Supplier,
)
from .serializers import (
    CategorySerializer,
    CheckoutSerializer,
    CreatePurchaseSerializer,
    CustomerSerializer,
    ExpenseSerializer,
    LoanRepaymentSerializer,
    LoanSerializer,
    MpesaPaymentSerializer,
    ProductSerializer,
    PurchaseSerializer,
    SaleSerializer,
    ShiftSerializer,
    ShopSerializer,
    SupplierSerializer,
)
from .permissions import grant_shop_admin_access
from .services import normalize_kenyan_phone, trigger_mpesa_stk_push


def _pct_change(current, previous):
    cur = float(current or 0)
    prev = float(previous or 0)
    if prev == 0:
        return 100.0 if cur > 0 else 0.0
    return round(((cur - prev) / prev) * 100, 1)


def _user_shops_queryset(user):
    qs = Shop.objects.filter(is_active=True)
    if user and user.is_authenticated and not user.is_superuser:
        return qs.filter(Q(owner=user) | Q(staff=user)).distinct()
    return qs


def _resolve_shop(request):
    """Resolve active shop from X-Shop-Id header or ?shop_id= query param."""
    raw_id = request.headers.get('X-Shop-Id') or request.query_params.get('shop_id')
    qs = _user_shops_queryset(getattr(request, 'user', None))
    if raw_id:
        try:
            shop = qs.filter(id=int(raw_id)).first()
            if shop:
                return shop
        except (TypeError, ValueError):
            pass
    shop = qs.order_by('id').first()
    if shop:
        return shop
    return Shop.get_default()


def _shop_settings_payload(shop):
    return {
        'id': shop.id,
        'shop_id': shop.id,
        'shop_name': shop.name,
        'shop_code': shop.code,
        'shop_tagline': shop.tagline,
        'location': shop.location,
        'phone': shop.phone,
        'currency_code': 'KSH',
        'tax_rate': str(shop.tax_rate),
        'low_stock_threshold': shop.low_stock_threshold,
        'mpesa_transaction_type': shop.mpesa_transaction_type,
        'mpesa_paybill': shop.mpesa_paybill,
        'mpesa_till_number': shop.mpesa_till_number,
        'default_prompt_phone': shop.default_prompt_phone,
    }


@api_view(['GET', 'PUT', 'PATCH'])
def shop_settings_view(request):
    shop = _resolve_shop(request)
    if request.method == 'GET':
        return Response(_shop_settings_payload(shop))

    data = request.data
    if 'shop_name' in data and str(data['shop_name']).strip():
        shop.name = str(data['shop_name']).strip()
    if 'shop_tagline' in data:
        shop.tagline = str(data['shop_tagline']).strip()
    if 'location' in data:
        shop.location = str(data['location']).strip()
    if 'phone' in data:
        shop.phone = str(data['phone']).strip()
    if 'tax_rate' in data:
        shop.tax_rate = Decimal(str(data['tax_rate'] or '0'))
    if 'low_stock_threshold' in data:
        shop.low_stock_threshold = max(1, int(data['low_stock_threshold'] or 5))
    if 'mpesa_transaction_type' in data and data['mpesa_transaction_type'] in (
        'CustomerBuyGoodsOnline',
        'CustomerPayBillOnline',
    ):
        shop.mpesa_transaction_type = data['mpesa_transaction_type']
    if 'mpesa_paybill' in data:
        shop.mpesa_paybill = str(data['mpesa_paybill']).strip() or '174379'
    if 'mpesa_till_number' in data:
        shop.mpesa_till_number = str(data['mpesa_till_number']).strip()
    if 'default_prompt_phone' in data:
        shop.default_prompt_phone = str(data['default_prompt_phone']).strip()
    shop.save()

    # Keep global ShopSetting #1 synced with default shop
    if shop.id == Shop.get_default().id:
        setting = ShopSetting.get_active()
        setting.shop_name = shop.name
        setting.shop_tagline = shop.tagline
        setting.currency_code = 'KSH'
        setting.tax_rate = shop.tax_rate
        setting.low_stock_threshold = shop.low_stock_threshold
        setting.mpesa_transaction_type = shop.mpesa_transaction_type
        setting.mpesa_paybill = shop.mpesa_paybill
        setting.mpesa_till_number = shop.mpesa_till_number
        setting.default_prompt_phone = shop.default_prompt_phone
        setting.save()

    return Response(_shop_settings_payload(shop))


class ShopViewSet(viewsets.ModelViewSet):
    serializer_class = ShopSerializer

    def get_queryset(self):
        return _user_shops_queryset(self.request.user).select_related('owner').order_by('id')

    @action(detail=False, methods=['post'], url_path='create-account')
    def create_account(self, request):
        """Super-admin endpoint to create a shop and its shop-scoped owner account in one step."""
        if not (request.user.is_authenticated and request.user.is_superuser):
            return Response(
                {'detail': 'Super-admin login is required to create shop accounts.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        shop_name = str(request.data.get('shop_name', '')).strip()
        username = str(request.data.get('username', '')).strip()
        password = str(request.data.get('password', '')).strip()
        email = str(request.data.get('email', '')).strip()
        location = str(request.data.get('location', '')).strip()
        phone = str(request.data.get('phone', '')).strip()
        mpesa_paybill = str(request.data.get('mpesa_paybill', '174379')).strip() or '174379'
        mpesa_till_number = str(request.data.get('mpesa_till_number', '')).strip()

        if not shop_name or not username or not password:
            return Response(
                {'detail': 'Shop name, username, and password are required.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if User.objects.filter(username__iexact=username).exists():
            return Response(
                {'detail': f'Username "{username}" already exists.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        with transaction.atomic():
            user = User.objects.create_user(username=username, email=email, password=password)
            shop = Shop.objects.create(
                name=shop_name,
                tagline=str(request.data.get('tagline', '')).strip() or 'Simple Kenyan Retail POS',
                location=location,
                phone=phone,
                owner=user,
                mpesa_paybill=mpesa_paybill,
                mpesa_till_number=mpesa_till_number,
                mpesa_transaction_type='CustomerBuyGoodsOnline' if mpesa_till_number else 'CustomerPayBillOnline',
            )
            shop.staff.add(user)
            grant_shop_admin_access(user)

        return Response(
            {
                'shop': ShopSerializer(shop).data,
                'user': {'id': user.id, 'username': user.username, 'email': user.email},
            },
            status=status.HTTP_201_CREATED,
        )


class CategoryViewSet(viewsets.ModelViewSet):
    serializer_class = CategorySerializer

    def get_queryset(self):
        shop = _resolve_shop(self.request)
        return (
            Category.objects.filter(Q(shop=shop) | Q(shop__isnull=True))
            .annotate(product_count=Count('products'))
            .order_by('name')
        )

    def perform_create(self, serializer):
        serializer.save(shop=_resolve_shop(self.request))


class ProductViewSet(viewsets.ModelViewSet):
    serializer_class = ProductSerializer
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get_queryset(self):
        shop = _resolve_shop(self.request)
        qs = Product.objects.select_related('category').filter(shop=shop, is_active=True)
        search = self.request.query_params.get('search', '').strip()
        category = self.request.query_params.get('category', '').strip()
        low_stock = self.request.query_params.get('low_stock', '').strip().lower()
        barcode = self.request.query_params.get('barcode', '').strip()
        supplier_id = self.request.query_params.get('supplier_id', '').strip()

        if search:
            qs = qs.filter(
                Q(name__icontains=search)
                | Q(description__icontains=search)
                | Q(tags__icontains=search)
                | Q(barcode__icontains=search)
            )
        if category and category != 'all':
            qs = qs.filter(Q(category__slug=category) | Q(category__name__iexact=category))
        if low_stock in ('true', '1', 'yes'):
            qs = qs.filter(stock__lte=shop.low_stock_threshold)
        if barcode:
            qs = qs.filter(barcode=barcode)
        if supplier_id:
            qs = qs.filter(supplier_id=supplier_id)
        return qs

    def _prepare_product_data(self, request, shop):
        data = request.data.copy()
        data['shop'] = shop.id
        category_name = data.pop('category_name', None)
        if isinstance(category_name, list):
            category_name = category_name[0] if category_name else ''
        if category_name and not data.get('category'):
            cat, _ = Category.objects.get_or_create(shop=shop, name=category_name.strip())
            data['category'] = cat.id
        if 'barcode' in data:
            raw_barcode = (data.get('barcode') or '').strip()
            data['barcode'] = raw_barcode or None
        return data

    def create(self, request, *args, **kwargs):
        shop = _resolve_shop(request)
        data = self._prepare_product_data(request, shop)
        raw_barcode = data.get('barcode')
        if raw_barcode:
            archived_match = Product.objects.filter(shop=shop, barcode=raw_barcode, is_active=False).first()
            if archived_match:
                serializer = self.get_serializer(archived_match, data=data, partial=True)
                serializer.is_valid(raise_exception=True)
                serializer.save(is_active=True)
                return Response(serializer.data, status=status.HTTP_201_CREATED)
        serializer = self.get_serializer(data=data)
        serializer.is_valid(raise_exception=True)
        serializer.save(is_active=True)
        return Response(serializer.data, status=status.HTTP_201_CREATED)

    def update(self, request, *args, **kwargs):
        partial = kwargs.pop('partial', False)
        instance = self.get_object()
        shop = instance.shop or _resolve_shop(request)
        data = self._prepare_product_data(request, shop)
        if 'is_active' not in request.data:
            data['is_active'] = instance.is_active
        serializer = self.get_serializer(instance, data=data, partial=partial)
        serializer.is_valid(raise_exception=True)
        self.perform_update(serializer)
        return Response(serializer.data)

    @action(detail=False, methods=['get'], url_path='by-barcode')
    def by_barcode(self, request):
        shop = _resolve_shop(request)
        code = request.query_params.get('code', '').strip()
        if not code:
            return Response({'detail': 'Barcode code parameter is required.'}, status=status.HTTP_400_BAD_REQUEST)
        product = Product.objects.filter(shop=shop, barcode=code, is_active=True).first()
        if not product:
            return Response({'detail': f'No product found with barcode {code}.'}, status=status.HTTP_404_NOT_FOUND)
        return Response(self.get_serializer(product).data)

    @action(detail=False, methods=['get'], url_path='archived')
    def archived(self, request):
        shop = _resolve_shop(request)
        qs = Product.objects.select_related('category').filter(shop=shop, is_active=False).order_by('-updated_at')
        return Response(self.get_serializer(qs, many=True).data)

    @action(detail=True, methods=['post'], url_path='adjust-stock')
    def adjust_stock(self, request, pk=None):
        shop = _resolve_shop(request)
        product = Product.objects.filter(pk=pk, shop=shop).first()
        if not product:
            return Response({'detail': 'Product not found.'}, status=status.HTTP_404_NOT_FOUND)
        try:
            delta = int(request.data.get('delta', 0))
        except (TypeError, ValueError):
            return Response({'detail': 'Invalid stock delta.'}, status=status.HTTP_400_BAD_REQUEST)
        product.stock = max(0, product.stock + delta)
        if product.stock > 0 and not product.is_active:
            product.is_active = True
        product.save(update_fields=['stock', 'is_active', 'updated_at'])
        return Response(self.get_serializer(product).data)

    @action(detail=True, methods=['post'], url_path='archive')
    def archive(self, request, pk=None):
        shop = _resolve_shop(request)
        product = Product.objects.filter(pk=pk, shop=shop).first()
        if not product:
            return Response({'detail': 'Product not found.'}, status=status.HTTP_404_NOT_FOUND)
        product.is_active = False
        product.save(update_fields=['is_active', 'updated_at'])
        return Response(self.get_serializer(product).data)

    @action(detail=True, methods=['post'], url_path='restore')
    def restore(self, request, pk=None):
        shop = _resolve_shop(request)
        product = Product.objects.filter(pk=pk, shop=shop).first()
        if not product:
            return Response({'detail': 'Product not found.'}, status=status.HTTP_404_NOT_FOUND)
        try:
            restock_qty = int(request.data.get('stock', 12))
        except (TypeError, ValueError):
            restock_qty = 12
        product.is_active = True
        if restock_qty > 0:
            product.stock = max(product.stock, restock_qty)
        product.save(update_fields=['is_active', 'stock', 'updated_at'])
        return Response(self.get_serializer(product).data)


class SupplierViewSet(viewsets.ModelViewSet):
    serializer_class = SupplierSerializer

    def get_queryset(self):
        shop = _resolve_shop(self.request)
        qs = (
            Supplier.objects.filter(shop=shop)
            .annotate(purchase_count=Count('purchases'))
            .order_by('name')
        )
        search = self.request.query_params.get('search', '').strip()
        if search:
            qs = qs.filter(
                Q(name__icontains=search)
                | Q(location__icontains=search)
                | Q(phone__icontains=search)
            )
        return qs

    def perform_create(self, serializer):
        serializer.save(shop=_resolve_shop(self.request))


class PurchaseViewSet(viewsets.ModelViewSet):
    serializer_class = PurchaseSerializer

    def get_queryset(self):
        shop = _resolve_shop(self.request)
        return Purchase.objects.prefetch_related('items').filter(shop=shop).order_by('-created_at')

    def create(self, request, *args, **kwargs):
        shop = _resolve_shop(request)
        serializer = CreatePurchaseSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        supplier = None
        if data.get('supplier_id'):
            supplier = Supplier.objects.filter(id=data['supplier_id'], shop=shop).first()
        supplier_name = (supplier.name if supplier else '') or data.get('supplier_name') or 'Direct Supplier'
        supplier_address = data.get('supplier_address') or (supplier.location if supplier else '')

        with transaction.atomic():
            subtotal = Decimal('0.00')
            total_tax = Decimal('0.00')
            total_amount = Decimal('0.00')
            resolved = []
            for item in data['items']:
                product = Product.objects.select_for_update().filter(id=item['product_id'], shop=shop).first()
                if not product:
                    return Response(
                        {'detail': f"Product #{item['product_id']} not found in this shop."},
                        status=status.HTTP_404_NOT_FOUND,
                    )
                qty = item['quantity']
                unit_cost = Decimal(str(item.get('unit_cost') if item.get('unit_cost') is not None else product.cost_price))
                uom = item.get('unit_of_measure') or 'Piece'
                tax_rate = Decimal(str(item.get('tax_rate') or '0'))
                line_sub = (unit_cost * qty).quantize(Decimal('0.01'))
                line_tax = (line_sub * (tax_rate / Decimal('100'))).quantize(Decimal('0.01'))
                line_total = (line_sub + line_tax).quantize(Decimal('0.01'))
                subtotal += line_sub
                total_tax += line_tax
                total_amount += line_total
                resolved.append((product, qty, unit_cost, uom, tax_rate, line_tax, line_total))

            recorded_by = request.user.username if request.user.is_authenticated else 'Admin'
            po_no = data.get('purchase_order_no') or f"PO-{timezone.now().strftime('%y%m%d%H%M')}"
            purchase = Purchase.objects.create(
                shop=shop,
                supplier=supplier,
                supplier_name=supplier_name,
                supplier_address=supplier_address,
                purchase_order_no=po_no,
                reference_no=data.get('reference_no', ''),
                use_centralized_warehouse=data.get('use_centralized_warehouse', True),
                warehouse=data.get('warehouse') or 'Main Warehouse',
                invoice_date=data.get('invoice_date') or timezone.localdate(),
                currency='KES',
                subtotal=subtotal.quantize(Decimal('0.01')),
                tax_amount=total_tax.quantize(Decimal('0.01')),
                total_amount=total_amount.quantize(Decimal('0.01')),
                payment_method=data['payment_method'],
                status='received',
                notes=data.get('notes', ''),
                recorded_by=recorded_by,
            )

            for product, qty, unit_cost, uom, tax_rate, line_tax, line_total in resolved:
                PurchaseItem.objects.create(
                    purchase=purchase,
                    product=product,
                    product_name=product.name,
                    unit_of_measure=uom,
                    tax_rate=tax_rate,
                    tax_amount=line_tax,
                    unit_cost=unit_cost,
                    quantity=qty,
                    line_total=line_total,
                )
                product.stock += qty
                if unit_cost > 0:
                    product.cost_price = unit_cost
                if supplier and not product.supplier_id:
                    product.supplier = supplier
                product.is_active = True
                product.save(update_fields=['stock', 'cost_price', 'supplier', 'is_active', 'updated_at'])

        return Response(PurchaseSerializer(purchase).data, status=status.HTTP_201_CREATED)


class ExpenseViewSet(viewsets.ModelViewSet):
    serializer_class = ExpenseSerializer

    def get_queryset(self):
        shop = _resolve_shop(self.request)
        return Expense.objects.filter(shop=shop).order_by('-created_at')

    def perform_create(self, serializer):
        shop = _resolve_shop(self.request)
        recorded_by = self.request.user.username if self.request.user.is_authenticated else 'Admin'
        serializer.save(shop=shop, currency='KSH', recorded_by=recorded_by)


class ShiftViewSet(viewsets.ModelViewSet):
    serializer_class = ShiftSerializer

    def get_queryset(self):
        shop = _resolve_shop(self.request)
        return Shift.objects.filter(shop=shop)

    @action(detail=False, methods=['get'])
    def current(self, request):
        shop = _resolve_shop(request)
        shift = Shift.objects.filter(shop=shop, is_open=True).first()
        if not shift:
            return Response({'shift': None})
        return Response({'shift': ShiftSerializer(shift).data})

    @action(detail=False, methods=['post'])
    def start(self, request):
        shop = _resolve_shop(request)
        existing = Shift.objects.filter(shop=shop, is_open=True).first()
        if existing:
            return Response(ShiftSerializer(existing).data)
        cashier_name = request.data.get('cashier_name') or (
            request.user.username if request.user.is_authenticated else 'Cashier'
        )
        opening_cash = Decimal(str(request.data.get('opening_cash') or '0'))
        shift = Shift.objects.create(
            shop=shop,
            cashier=request.user if request.user.is_authenticated else None,
            cashier_name=cashier_name,
            opening_cash=opening_cash,
            is_open=True,
        )
        return Response(ShiftSerializer(shift).data, status=status.HTTP_201_CREATED)

    @action(detail=False, methods=['post'])
    def end(self, request):
        shop = _resolve_shop(request)
        shift = Shift.objects.filter(shop=shop, is_open=True).first()
        if not shift:
            return Response({'detail': 'No active shift to close.'}, status=status.HTTP_404_NOT_FOUND)
        shift.closing_cash = Decimal(str(request.data.get('closing_cash') or '0'))
        shift.ended_at = timezone.now()
        shift.is_open = False
        shift.save()
        return Response(ShiftSerializer(shift).data)


class SaleViewSet(viewsets.ModelViewSet):
    serializer_class = SaleSerializer

    def get_queryset(self):
        shop = _resolve_shop(self.request)
        qs = Sale.objects.prefetch_related('items', 'mpesa_payments').filter(shop=shop)
        search = self.request.query_params.get('search', '').strip()
        payment_method = self.request.query_params.get('payment_method', '').strip().lower()
        sale_status = self.request.query_params.get('status', '').strip().lower()
        date_from = self.request.query_params.get('date_from', '').strip()
        date_to = self.request.query_params.get('date_to', '').strip()
        sort = self.request.query_params.get('sort', 'newest').strip().lower()

        if search:
            q_filter = (
                Q(cashier_name__icontains=search)
                | Q(customer_name__icontains=search)
                | Q(customer_phone__icontains=search)
                | Q(receipt_id__icontains=search)
            )
            if search.isdigit():
                q_filter |= Q(id=int(search))
            qs = qs.filter(q_filter)
        if payment_method in ('cash', 'mpesa'):
            qs = qs.filter(payment_method=payment_method)
        if sale_status and sale_status != 'all':
            qs = qs.filter(status=sale_status)
        if date_from:
            qs = qs.filter(created_at__date__gte=date_from)
        if date_to:
            qs = qs.filter(created_at__date__lte=date_to)

        return qs.order_by('created_at' if sort == 'oldest' else '-created_at')

    @action(detail=False, methods=['post'])
    def checkout(self, request):
        shop = _resolve_shop(request)
        serializer = CheckoutSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        payment_method = data['payment_method']
        customer_phone = (data.get('customer_phone') or shop.default_prompt_phone or '').strip()

        if payment_method == 'mpesa' and not customer_phone:
            return Response(
                {'detail': 'Customer M-Pesa phone number is required for M-Pesa checkout.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        with transaction.atomic():
            subtotal = Decimal('0.00')
            total_cost = Decimal('0.00')
            resolved_items = []

            for item in data['items']:
                product = Product.objects.select_for_update().filter(
                    id=item['product_id'], shop=shop, is_active=True
                ).first()
                if not product:
                    return Response(
                        {'detail': f"Product #{item['product_id']} not found."},
                        status=status.HTTP_404_NOT_FOUND,
                    )
                qty = item['quantity']
                if product.stock < qty:
                    return Response(
                        {'detail': f"Insufficient stock for '{product.name}' ({product.stock} remaining)."},
                        status=status.HTTP_400_BAD_REQUEST,
                    )
                line_total = product.price * qty
                subtotal += line_total
                total_cost += product.cost_price * qty
                resolved_items.append((product, qty, line_total))

            tax_rate = shop.tax_rate / Decimal('100')
            tax_amount = (subtotal * tax_rate).quantize(Decimal('0.01'))
            total_amount = (subtotal + tax_amount).quantize(Decimal('0.01'))

            active_shift = Shift.objects.filter(shop=shop, is_open=True).first()
            cashier_name = data.get('cashier_name') or (
                request.user.username if request.user.is_authenticated else 'Cashier'
            )

            initial_status = 'pending' if payment_method == 'mpesa' else 'paid'
            receipt_id = '' if payment_method == 'mpesa' else f"CASH-{timezone.now().strftime('%Y%m%d%H%M%S')}"
            customer_obj = None
            if data.get('customer_id'):
                customer_obj = Customer.objects.filter(id=data['customer_id'], shop=shop).first()

            sale = Sale.objects.create(
                shop=shop,
                cashier=request.user if request.user.is_authenticated else None,
                cashier_name=cashier_name,
                shift=active_shift,
                customer=customer_obj,
                customer_name=(customer_obj.name if customer_obj else data.get('customer_name')) or 'Walk-in Customer',
                customer_phone=(customer_obj.phone if customer_obj and not customer_phone else customer_phone),
                currency='KSH',
                subtotal=subtotal,
                tax_amount=tax_amount,
                total_amount=total_amount,
                total_cost=total_cost,
                payment_method=payment_method,
                status=initial_status,
                receipt_id=receipt_id,
                notes=data.get('notes', ''),
            )

            for product, qty, line_total in resolved_items:
                SaleItem.objects.create(
                    sale=sale,
                    product=product,
                    product_name=product.name,
                    unit_price=product.price,
                    unit_cost=product.cost_price,
                    quantity=qty,
                    line_total=line_total,
                )
                product.stock -= qty
                product.save(update_fields=['stock', 'updated_at'])

        mpesa_result = None
        if payment_method == 'mpesa':
            try:
                mpesa_result = trigger_mpesa_stk_push(
                    phone_number=customer_phone,
                    amount=total_amount,
                    account_ref=f"BIZPOA-{sale.id}",
                    description=f"{shop.name} Order #{sale.id}",
                    shop_config=shop,
                )
                checkout_id = mpesa_result['checkout_request_id']
                mpesa_payment = MpesaPayment.objects.create(
                    shop=shop,
                    sale=sale,
                    customer_name=sale.customer_name,
                    phone_number=mpesa_result['phone_number'],
                    amount=total_amount,
                    checkout_request_id=checkout_id,
                    merchant_request_id=mpesa_result['merchant_request_id'],
                    status='Pending' if mpesa_result['response_code'] == '0' else 'Failed',
                    response_description=mpesa_result['customer_message'] or mpesa_result['response_description'],
                )
                if checkout_id:
                    sale.receipt_id = checkout_id
                if mpesa_result['response_code'] != '0':
                    sale.status = 'failed'
                sale.save(update_fields=['receipt_id', 'status'])
                mpesa_result['payment_id'] = mpesa_payment.id
            except Exception as exc:
                MpesaPayment.objects.create(
                    shop=shop,
                    sale=sale,
                    customer_name=sale.customer_name,
                    phone_number=normalize_kenyan_phone(customer_phone),
                    amount=total_amount,
                    status='Failed',
                    response_description=str(exc),
                )
                sale.status = 'failed'
                sale.save(update_fields=['status'])
                mpesa_result = {'error': str(exc), 'response_code': 'ERR'}

        return Response(
            {
                'sale': SaleSerializer(sale).data,
                'mpesa': mpesa_result,
            },
            status=status.HTTP_201_CREATED,
        )

    @action(detail=True, methods=['post'], url_path='confirm-payment')
    def confirm_payment(self, request, pk=None):
        sale = self.get_object()
        new_status = request.data.get('status', 'paid')
        receipt = request.data.get('receipt_id') or sale.receipt_id or f"MPESA-{sale.id:05d}"
        if new_status not in ('paid', 'pending', 'failed'):
            return Response({'detail': 'Invalid status.'}, status=status.HTTP_400_BAD_REQUEST)
        sale.status = new_status
        sale.receipt_id = receipt
        sale.save(update_fields=['status', 'receipt_id'])
        mp = sale.mpesa_payments.first()
        if mp:
            mp.status = {'paid': 'Paid', 'pending': 'Pending', 'failed': 'Failed'}[new_status]
            if new_status == 'paid' and not mp.mpesa_receipt_number:
                mp.mpesa_receipt_number = receipt
            mp.save(update_fields=['status', 'mpesa_receipt_number'])
        return Response(SaleSerializer(sale).data)

    @action(detail=False, methods=['get'], url_path='export-csv')
    def export_csv(self, request):
        sales = self.get_queryset()
        response = HttpResponse(content_type='text/csv')
        response['Content-Disposition'] = 'attachment; filename="bizpoa_pos_sales.csv"'
        writer = csv.writer(response)
        writer.writerow(['Sale ID', 'Shop', 'Cashier', 'Customer', 'Payment Method', 'Status', 'Currency', 'Subtotal', 'Tax', 'Total', 'Receipt ID', 'Date'])
        for s in sales:
            writer.writerow([
                f'Sale #{s.id}',
                s.shop.name if s.shop else 'BizPoa POS',
                s.cashier_name,
                s.customer_name,
                s.payment_method,
                s.status,
                'KSH',
                s.subtotal,
                s.tax_amount,
                s.total_amount,
                s.receipt_id or 'No transactionID',
                timezone.localtime(s.created_at).strftime('%Y-%m-%d %H:%M'),
            ])
        return response


@api_view(['GET'])
def dashboard_summary(request):
    shop = _resolve_shop(request)
    now = timezone.localtime(timezone.now())
    today = now.date()
    yesterday = today - timedelta(days=1)
    month_start = today.replace(day=1)
    last_month_end = month_start - timedelta(days=1)
    last_month_start = last_month_end.replace(day=1)

    paid_sales = Sale.objects.filter(shop=shop, status='paid', payment_method__in=['cash', 'mpesa'])
    today_qs = paid_sales.filter(created_at__date=today)
    yesterday_qs = paid_sales.filter(created_at__date=yesterday)
    month_qs = paid_sales.filter(created_at__date__gte=month_start)
    last_month_qs = paid_sales.filter(created_at__date__gte=last_month_start, created_at__date__lte=last_month_end)

    rev_today = today_qs.aggregate(total=Sum('total_amount'))['total'] or Decimal('0.00')
    rev_yesterday = yesterday_qs.aggregate(total=Sum('total_amount'))['total'] or Decimal('0.00')

    sales_today_count = today_qs.count()
    sales_yesterday_count = yesterday_qs.count()

    month_rev = month_qs.aggregate(total=Sum('total_amount'))['total'] or Decimal('0.00')
    month_cost = month_qs.aggregate(total=Sum('total_cost'))['total'] or Decimal('0.00')
    month_expenses = (
        Expense.objects.filter(shop=shop, expense_date__gte=month_start).aggregate(total=Sum('amount'))['total']
        or Decimal('0.00')
    )
    monthly_profit = month_rev - month_cost - month_expenses

    last_month_rev = last_month_qs.aggregate(total=Sum('total_amount'))['total'] or Decimal('0.00')
    last_month_cost = last_month_qs.aggregate(total=Sum('total_cost'))['total'] or Decimal('0.00')
    last_month_expenses = (
        Expense.objects.filter(
            shop=shop, expense_date__gte=last_month_start, expense_date__lte=last_month_end
        ).aggregate(total=Sum('amount'))['total']
        or Decimal('0.00')
    )
    last_month_profit = last_month_rev - last_month_cost - last_month_expenses

    seven_days_ago = today - timedelta(days=6)
    prev_seven_days_start = seven_days_ago - timedelta(days=7)
    daily_rows = (
        paid_sales.filter(created_at__date__gte=prev_seven_days_start)
        .annotate(day=TruncDate('created_at'))
        .values('day')
        .annotate(revenue=Sum('total_amount'), cost=Sum('total_cost'), count=Count('id'))
        .order_by('day')
    )
    daily_map = {row['day']: row for row in daily_rows}
    sales_performance = []
    last_week_performance = []
    for offset in range(7):
        d = seven_days_ago + timedelta(days=offset)
        prev_d = prev_seven_days_start + timedelta(days=offset)
        row = daily_map.get(d, {})
        prev_row = daily_map.get(prev_d, {})
        rev = float(row.get('revenue') or 0)
        cost = float(row.get('cost') or 0)
        prev_rev = float(prev_row.get('revenue') or 0)
        sales_performance.append({
            'date': d.strftime('%a'),
            'full_date': d.isoformat(),
            'revenue': round(rev, 2),
            'profit': round(rev - cost, 2),
            'orders': row.get('count', 0),
        })
        last_week_performance.append({
            'date': d.strftime('%a'),
            'full_date': prev_d.isoformat(),
            'revenue': round(prev_rev, 2),
            'orders': prev_row.get('count', 0),
        })

    # Period filter support for Reports (default 30 days)
    raw_days = request.query_params.get('days', '30')
    try:
        days_int = int(raw_days)
    except (TypeError, ValueError):
        days_int = 30
    period_qs = paid_sales if days_int <= 0 else paid_sales.filter(created_at__date__gte=today - timedelta(days=days_int - 1))
    period_sales_total = period_qs.aggregate(total=Sum('total_amount'))['total'] or Decimal('0.00')
    period_cogs_total = period_qs.aggregate(total=Sum('total_cost'))['total'] or Decimal('0.00')
    period_profit = period_sales_total - period_cogs_total

    # Bar chart trend (up to 10-14 buckets for Reports)
    trend_days = 10 if days_int <= 0 or days_int > 14 else days_int
    trend_start = today - timedelta(days=trend_days - 1)
    trend_rows = (
        paid_sales.filter(created_at__date__gte=trend_start)
        .annotate(day=TruncDate('created_at'))
        .values('day')
        .annotate(revenue=Sum('total_amount'), count=Count('id'))
        .order_by('day')
    )
    trend_map = {r['day']: r for r in trend_rows}
    sales_trend = []
    for offset in range(trend_days):
        d = trend_start + timedelta(days=offset)
        r = trend_map.get(d, {})
        sales_trend.append({
            'date': d.strftime('%d %b'),
            'full_date': d.isoformat(),
            'revenue': float(r.get('revenue') or 0),
            'orders': r.get('count', 0),
        })

    payment_rows = (
        paid_sales.values('payment_method')
        .annotate(total=Sum('total_amount'), count=Count('id'))
        .order_by('-total')
    )
    payment_method_performance = [
        {
            'method': r['payment_method'],
            'total': float(r['total'] or 0),
            'count': r['count'],
        }
        for r in payment_rows
    ]

    popular_rows = (
        SaleItem.objects.filter(sale__shop=shop, sale__status='paid')
        .values('product_id', 'product_name')
        .annotate(units_sold=Sum('quantity'), revenue=Sum('line_total'))
        .order_by('-units_sold', '-revenue')[:5]
    )
    popular_products = []
    for row in popular_rows:
        prod = Product.objects.filter(id=row['product_id']).first()
        img = ''
        if prod:
            img = request.build_absolute_uri(prod.image.url) if prod.image else (prod.image_url or '')
        popular_products.append({
            'product_id': row['product_id'],
            'name': row['product_name'],
            'units_sold': row['units_sold'],
            'revenue': float(row['revenue'] or 0),
            'price': float(prod.price) if prod else 0,
            'image': img,
        })

    all_sales = Sale.objects.filter(shop=shop, payment_method__in=['cash', 'mpesa'])
    total_revenue = paid_sales.aggregate(total=Sum('total_amount'))['total'] or Decimal('0.00')
    total_cogs = paid_sales.aggregate(total=Sum('total_cost'))['total'] or Decimal('0.00')
    gross_profit = total_revenue - total_cogs
    total_expenses = Expense.objects.filter(shop=shop).aggregate(total=Sum('amount'))['total'] or Decimal('0.00')
    total_purchases = Purchase.objects.filter(shop=shop).aggregate(total=Sum('total_amount'))['total'] or Decimal('0.00')
    net_profit = gross_profit - total_expenses

    cash_inflow = paid_sales.filter(payment_method='cash').aggregate(total=Sum('total_amount'))['total'] or Decimal('0.00')
    mpesa_inflow = paid_sales.filter(payment_method='mpesa').aggregate(total=Sum('total_amount'))['total'] or Decimal('0.00')

    active_products_qs = Product.objects.filter(shop=shop, is_active=True)
    total_products = active_products_qs.count()
    low_stock_count = active_products_qs.filter(stock__lte=shop.low_stock_threshold).count()
    total_customers = Customer.objects.filter(shop=shop).count()

    loans_qs = Loan.objects.filter(shop=shop)
    total_loans_amount = loans_qs.aggregate(total=Sum('amount'))['total'] or Decimal('0.00')
    total_loans_paid = loans_qs.aggregate(total=Sum('amount_paid'))['total'] or Decimal('0.00')
    outstanding_loans = max(Decimal('0.00'), total_loans_amount - total_loans_paid)

    recent_sales = SaleSerializer(all_sales[:10], many=True).data

    return Response({
        'shop': ShopSerializer(shop).data,
        'currency': 'KES',
        'revenue_today': float(rev_today),
        'revenue_change_pct': _pct_change(rev_today, rev_yesterday),
        'sales_today': sales_today_count,
        'sales_change_pct': _pct_change(sales_today_count, sales_yesterday_count),
        'monthly_profit': float(monthly_profit),
        'profit_change_pct': _pct_change(monthly_profit, last_month_profit),
        'total_products': total_products,
        'total_customers': total_customers,
        'total_loans': float(total_loans_amount),
        'outstanding_loans': float(outstanding_loans),
        'period_sales': float(period_sales_total),
        'period_profit': float(period_profit),
        'low_stock_count': low_stock_count,
        'sales_performance': sales_performance,
        'last_week_performance': last_week_performance,
        'sales_trend': sales_trend,
        'payment_method_performance': payment_method_performance,
        'popular_products': popular_products,
        'recent_sales': recent_sales,
        'finances': {
            'gross_sales': float(total_revenue),
            'cogs': float(total_cogs),
            'gross_profit': float(gross_profit),
            'total_expenses': float(total_expenses),
            'total_purchases': float(total_purchases),
            'net_profit': float(net_profit),
            'cash_inflow': float(cash_inflow),
            'mpesa_inflow': float(mpesa_inflow),
        },
        'sales_metrics': {
            'complete_today': sales_today_count,
            'pending_sales': all_sales.filter(status='pending').count(),
            'failed_sales': all_sales.filter(status='failed').count(),
            'complete_this_month': month_qs.count(),
            'overall_complete_sales': paid_sales.count(),
            'total_revenue': float(total_revenue),
        },
    })


class CustomerViewSet(viewsets.ModelViewSet):
    serializer_class = CustomerSerializer
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get_queryset(self):
        shop = _resolve_shop(self.request)
        qs = Customer.objects.filter(shop=shop)
        search = self.request.query_params.get('search', '').strip()
        if search:
            qs = qs.filter(
                Q(name__icontains=search)
                | Q(national_id__icontains=search)
                | Q(phone__icontains=search)
            )
        return qs

    def create(self, request, *args, **kwargs):
        shop = _resolve_shop(request)
        data = request.data.copy()
        data['shop'] = shop.id
        serializer = self.get_serializer(data=data)
        serializer.is_valid(raise_exception=True)
        self.perform_create(serializer)
        return Response(serializer.data, status=status.HTTP_201_CREATED)

    def update(self, request, *args, **kwargs):
        partial = kwargs.pop('partial', False)
        instance = self.get_object()
        shop = instance.shop or _resolve_shop(request)
        data = request.data.copy()
        data['shop'] = shop.id
        serializer = self.get_serializer(instance, data=data, partial=partial)
        serializer.is_valid(raise_exception=True)
        self.perform_update(serializer)
        return Response(serializer.data)

    @action(detail=True, methods=['get'], url_path='loans')
    def loans(self, request, pk=None):
        customer = self.get_object()
        loans = customer.loans.prefetch_related('repayments').all()
        return Response({
            'customer': CustomerSerializer(customer, context={'request': request}).data,
            'loans': LoanSerializer(loans, many=True).data,
        })

    @action(detail=True, methods=['post'], url_path='purge-id-image')
    def purge_id_image(self, request, pk=None):
        """Privacy & data retention: delete stored National ID photo while retaining customer record."""
        customer = self.get_object()
        if customer.id_image:
            customer.id_image.delete(save=False)
            customer.id_image = None
            customer.save(update_fields=['id_image', 'updated_at'])
        return Response(CustomerSerializer(customer, context={'request': request}).data)

    @action(detail=False, methods=['post'], url_path='scan-id')
    def scan_id(self, request):
        """Validate uploaded National ID image and extract detectable ID digits/metadata for verification."""
        uploaded = request.FILES.get('id_image') or request.FILES.get('image')
        if not uploaded:
            return Response({'detail': 'Please attach a National ID image file.'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            img = Image.open(uploaded)
            img.verify()
            uploaded.seek(0)
            img2 = Image.open(uploaded)
            width, height = img2.size
            exif_text = ''
            try:
                info = img2.info or {}
                exif_text = ' '.join(str(v) for v in info.values())
            except Exception:
                pass
        except Exception:
            return Response({'detail': 'Uploaded file is not a valid image.'}, status=status.HTTP_400_BAD_REQUEST)

        ocr_text = ''
        ocr_method = 'image-check'
        try:
            import pytesseract  # optional if installed
            uploaded.seek(0)
            ocr_text = pytesseract.image_to_string(Image.open(uploaded))
            ocr_method = 'tesseract-ocr'
        except Exception:
            pass

        combined_hint = f"{ocr_text} {exif_text} {uploaded.name}"
        id_match = re.search(r'(?<!\d)(\d{7,9})(?!\d)', combined_hint)
        detected_id = id_match.group(1) if id_match else ''

        # Extract probable capitalized full name from OCR text if available
        detected_name = ''
        if ocr_text:
            for line in ocr_text.splitlines():
                clean = re.sub(r'[^A-Za-z\s]', '', line).strip()
                words = [w for w in clean.split() if len(w) >= 2]
                if len(words) >= 2 and not any(
                    kw in clean.upper() for kw in ('REPUBLIC', 'KENYA', 'IDENTITY', 'CARD', 'NATIONAL', 'SERIAL')
                ):
                    detected_name = ' '.join(words[:3]).title()
                    break

        return Response({
            'image_valid': True,
            'filename': uploaded.name,
            'dimensions': f'{width}x{height}',
            'ocr_method': ocr_method,
            'detected_national_id': detected_id,
            'detected_name': detected_name,
            'message': (
                'National ID photo processed. Please verify the customer name, National ID, and phone before saving.'
            ),
        })


class LoanViewSet(viewsets.ModelViewSet):
    serializer_class = LoanSerializer

    def get_queryset(self):
        shop = _resolve_shop(self.request)
        qs = Loan.objects.select_related('customer').prefetch_related('repayments').filter(shop=shop)
        st = self.request.query_params.get('status', '').strip().lower()
        customer_id = self.request.query_params.get('customer_id', '').strip()
        if st == 'outstanding':
            qs = qs.filter(status__in=['pending', 'partial'])
        elif st in ('pending', 'partial', 'paid'):
            qs = qs.filter(status=st)
        if customer_id:
            qs = qs.filter(customer_id=customer_id)
        return qs

    def create(self, request, *args, **kwargs):
        shop = _resolve_shop(request)
        data = request.data.copy()
        data['shop'] = shop.id
        if not data.get('recorded_by') and request.user.is_authenticated:
            data['recorded_by'] = request.user.username
        serializer = self.get_serializer(data=data)
        serializer.is_valid(raise_exception=True)
        self.perform_create(serializer)
        return Response(serializer.data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['post'], url_path='repayments')
    def record_repayment(self, request, pk=None):
        loan = self.get_object()
        try:
            amount_paid = Decimal(str(request.data.get('amount_paid', 0)))
            if amount_paid <= 0:
                raise ValueError
        except Exception:
            return Response({'detail': 'Valid positive repayment amount is required.'}, status=status.HTTP_400_BAD_REQUEST)

        payment_date = request.data.get('payment_date') or timezone.localdate().isoformat()
        payment_method = request.data.get('payment_method', 'cash')
        if payment_method not in ('cash', 'mpesa'):
            payment_method = 'cash'
        notes = request.data.get('notes', '')
        recorded_by = request.user.username if request.user.is_authenticated else request.data.get('recorded_by', 'Admin')

        repayment = LoanRepayment.objects.create(
            loan=loan,
            amount_paid=amount_paid,
            payment_date=payment_date,
            payment_method=payment_method,
            notes=notes,
            recorded_by=recorded_by,
        )
        loan.refresh_from_db()
        return Response({
            'repayment': LoanRepaymentSerializer(repayment).data,
            'loan': LoanSerializer(loan).data,
        }, status=status.HTTP_201_CREATED)


class LoanRepaymentViewSet(viewsets.ModelViewSet):
    serializer_class = LoanRepaymentSerializer

    def get_queryset(self):
        shop = _resolve_shop(self.request)
        qs = LoanRepayment.objects.select_related('loan', 'loan__customer').filter(loan__shop=shop)
        loan_id = self.request.query_params.get('loan_id', '').strip()
        if loan_id:
            qs = qs.filter(loan_id=loan_id)
        return qs


@api_view(['POST'])
def mpesa_stk_push_view(request):
    shop = _resolve_shop(request)
    phone_number = (request.data.get('phone_number') or shop.default_prompt_phone or '').strip()
    raw_amount = request.data.get('amount', 0)
    customer_name = request.data.get('customer_name', 'Walk-in Customer')
    sale_id = request.data.get('sale_id')

    try:
        amount = Decimal(str(raw_amount))
        if amount <= 0:
            raise ValueError
    except Exception:
        return Response({'detail': 'Valid positive amount is required.'}, status=status.HTTP_400_BAD_REQUEST)

    if not phone_number:
        return Response({'detail': 'Phone number is required.'}, status=status.HTTP_400_BAD_REQUEST)

    sale = Sale.objects.filter(id=sale_id, shop=shop).first() if sale_id else None
    try:
        result = trigger_mpesa_stk_push(
            phone_number=phone_number,
            amount=amount,
            account_ref='BizPoaPOS',
            description=f'{shop.name} Payment',
            shop_config=shop,
        )
        mp = MpesaPayment.objects.create(
            shop=shop,
            sale=sale,
            customer_name=customer_name,
            phone_number=result['phone_number'],
            amount=amount,
            checkout_request_id=result['checkout_request_id'],
            merchant_request_id=result['merchant_request_id'],
            status='Pending' if result['response_code'] == '0' else 'Failed',
            response_description=result['customer_message'] or result['response_description'],
        )
        return Response({'payment': MpesaPaymentSerializer(mp).data, 'daraja': result})
    except Exception as exc:
        return Response({'detail': f'M-Pesa STK Push failed: {exc}'}, status=status.HTTP_502_BAD_GATEWAY)


@api_view(['POST'])
def mpesa_callback_view(request):
    """Safaricom Daraja STK Push Callback webhook handler."""
    stk_callback = request.data.get('Body', {}).get('stkCallback', {})
    checkout_id = stk_callback.get('CheckoutRequestID', '')
    result_code = stk_callback.get('ResultCode')
    result_desc = stk_callback.get('ResultDesc', '')

    mp = MpesaPayment.objects.filter(checkout_request_id=checkout_id).first()
    if not mp:
        return Response({'ResultCode': 0, 'ResultDesc': 'Callback received'})

    if result_code == 0:
        metadata_items = stk_callback.get('CallbackMetadata', {}).get('Item', [])
        receipt = ''
        for item in metadata_items:
            if item.get('Name') == 'MpesaReceiptNumber':
                receipt = str(item.get('Value', ''))
        mp.status = 'Paid'
        mp.mpesa_receipt_number = receipt
        mp.response_description = result_desc
        mp.save()
        if mp.sale:
            mp.sale.status = 'paid'
            mp.sale.receipt_id = receipt or checkout_id
            mp.sale.save(update_fields=['status', 'receipt_id'])
    else:
        mp.status = 'Failed'
        mp.response_description = result_desc
        mp.save()
        if mp.sale:
            mp.sale.status = 'failed'
            mp.sale.save(update_fields=['status'])

    return Response({'ResultCode': 0, 'ResultDesc': 'Accepted'})


@api_view(['GET'])
def mpesa_payments_list(request):
    shop = _resolve_shop(request)
    payments = MpesaPayment.objects.filter(shop=shop)[:50]
    return Response(MpesaPaymentSerializer(payments, many=True).data)


@api_view(['POST'])
def auth_login_view(request):
    identifier = request.data.get('username', '').strip()
    password = request.data.get('password', '')
    if not identifier or not password:
        return Response({'detail': 'Username and password are required.'}, status=status.HTTP_400_BAD_REQUEST)

    matched_user = (
        User.objects.filter(username__iexact=identifier).first()
        or User.objects.filter(email__iexact=identifier).first()
    )
    if matched_user and not matched_user.is_active:
        return Response(
            {'detail': 'This account is inactive. Please ask an administrator to activate it.'},
            status=status.HTTP_401_UNAUTHORIZED,
        )

    login_username = matched_user.username if matched_user else identifier
    user = authenticate(request, username=login_username, password=password)
    if not user:
        return Response({'detail': 'Invalid username or password.'}, status=status.HTTP_401_UNAUTHORIZED)

    shops = _user_shops_queryset(user).order_by('id')
    if not user.is_superuser and not shops.exists():
        return Response(
            {'detail': 'No shop is assigned to this account yet. Ask an administrator to assign your shop in Backend Admin.'},
            status=status.HTTP_403_FORBIDDEN,
        )

    token, _ = Token.objects.get_or_create(user=user)
    return Response({
        'token': token.key,
        'user': {
            'id': user.id,
            'username': user.username,
            'email': user.email,
            'is_staff': user.is_staff,
            'is_superuser': user.is_superuser,
        },
        'shops': ShopSerializer(shops, many=True).data,
    })


@api_view(['POST'])
def auth_logout_view(request):
    if request.user.is_authenticated:
        Token.objects.filter(user=request.user).delete()
    return Response({'detail': 'Logged out successfully.'})


@api_view(['GET'])
def auth_me_view(request):
    if not request.user.is_authenticated:
        return Response({'user': None, 'shops': []})
    shops = _user_shops_queryset(request.user).order_by('id')
    return Response({
        'user': {
            'id': request.user.id,
            'username': request.user.username,
            'email': request.user.email,
            'is_staff': request.user.is_staff,
            'is_superuser': request.user.is_superuser,
        },
        'shops': ShopSerializer(shops, many=True).data,
    })
