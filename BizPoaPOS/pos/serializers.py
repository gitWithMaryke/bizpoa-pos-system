from decimal import Decimal
from django.db.models import Sum
from rest_framework import serializers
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


class ShopSerializer(serializers.ModelSerializer):
    owner_username = serializers.CharField(source='owner.username', read_only=True, default='')

    class Meta:
        model = Shop
        fields = [
            'id', 'name', 'code', 'tagline', 'location', 'phone',
            'owner', 'owner_username', 'tax_rate', 'low_stock_threshold',
            'mpesa_transaction_type', 'mpesa_paybill', 'mpesa_till_number',
            'default_prompt_phone', 'is_active', 'created_at',
        ]


class ShopSettingSerializer(serializers.ModelSerializer):
    class Meta:
        model = ShopSetting
        fields = [
            'id', 'shop_name', 'shop_tagline', 'currency_code',
            'tax_rate', 'low_stock_threshold', 'mpesa_transaction_type',
            'mpesa_paybill', 'mpesa_till_number', 'default_prompt_phone', 'updated_at',
        ]


class CategorySerializer(serializers.ModelSerializer):
    product_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = Category
        fields = ['id', 'shop', 'name', 'slug', 'product_count']


class ProductSerializer(serializers.ModelSerializer):
    category_name = serializers.CharField(source='category.name', read_only=True, default='')
    supplier_name = serializers.CharField(source='supplier.name', read_only=True, default='')
    is_low_stock = serializers.BooleanField(read_only=True)
    display_image = serializers.SerializerMethodField()

    class Meta:
        model = Product
        fields = [
            'id', 'shop', 'name', 'description', 'barcode', 'category', 'category_name',
            'supplier', 'supplier_name', 'tags', 'price', 'cost_price', 'stock',
            'image', 'image_url', 'display_image', 'is_low_stock', 'is_active',
            'created_at', 'updated_at',
        ]

    def get_display_image(self, obj):
        request = self.context.get('request')
        if obj.image:
            url = obj.image.url
            return request.build_absolute_uri(url) if request else url
        return obj.image_url or ''


class SupplierSerializer(serializers.ModelSerializer):
    purchase_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = Supplier
        fields = ['id', 'shop', 'name', 'phone', 'email', 'location', 'notes', 'purchase_count', 'created_at']


class PurchaseItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = PurchaseItem
        fields = [
            'id', 'product', 'product_name', 'unit_of_measure',
            'tax_rate', 'tax_amount', 'unit_cost', 'quantity', 'line_total',
        ]


class PurchaseSerializer(serializers.ModelSerializer):
    items = PurchaseItemSerializer(many=True, read_only=True)

    class Meta:
        model = Purchase
        fields = [
            'id', 'shop', 'supplier', 'supplier_name', 'supplier_address',
            'purchase_order_no', 'reference_no', 'use_centralized_warehouse',
            'warehouse', 'invoice_date', 'currency', 'subtotal', 'tax_amount',
            'total_amount', 'payment_method', 'status', 'notes', 'recorded_by',
            'created_at', 'items',
        ]


class PurchaseItemInputSerializer(serializers.Serializer):
    product_id = serializers.IntegerField()
    quantity = serializers.IntegerField(min_value=1)
    unit_cost = serializers.DecimalField(max_digits=12, decimal_places=2, required=False)
    unit_of_measure = serializers.CharField(max_length=30, required=False, default='Piece')
    tax_rate = serializers.DecimalField(max_digits=5, decimal_places=2, required=False, default=Decimal('0.00'))


class CreatePurchaseSerializer(serializers.Serializer):
    supplier_id = serializers.IntegerField(required=False, allow_null=True)
    supplier_name = serializers.CharField(max_length=150, required=False, allow_blank=True, default='')
    supplier_address = serializers.CharField(max_length=200, required=False, allow_blank=True, default='')
    purchase_order_no = serializers.CharField(max_length=60, required=False, allow_blank=True, default='')
    reference_no = serializers.CharField(max_length=80, required=False, allow_blank=True, default='')
    use_centralized_warehouse = serializers.BooleanField(required=False, default=True)
    warehouse = serializers.CharField(max_length=120, required=False, allow_blank=True, default='Main Warehouse')
    invoice_date = serializers.DateField(required=False, allow_null=True)
    payment_method = serializers.ChoiceField(choices=['cash', 'mpesa'], default='cash')
    notes = serializers.CharField(required=False, allow_blank=True, default='')
    items = PurchaseItemInputSerializer(many=True, allow_empty=False)


class ExpenseSerializer(serializers.ModelSerializer):
    class Meta:
        model = Expense
        fields = [
            'id', 'shop', 'title', 'category', 'currency', 'amount',
            'payment_method', 'notes', 'recorded_by', 'expense_date', 'created_at',
        ]


class ShiftSerializer(serializers.ModelSerializer):
    class Meta:
        model = Shift
        fields = [
            'id', 'shop', 'cashier', 'cashier_name', 'opening_cash',
            'closing_cash', 'started_at', 'ended_at', 'is_open',
        ]


class SaleItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = SaleItem
        fields = ['id', 'product', 'product_name', 'unit_price', 'unit_cost', 'quantity', 'line_total']


class MpesaPaymentSerializer(serializers.ModelSerializer):
    class Meta:
        model = MpesaPayment
        fields = [
            'id', 'shop', 'sale', 'customer_name', 'phone_number', 'amount',
            'checkout_request_id', 'merchant_request_id',
            'mpesa_receipt_number', 'status', 'response_description', 'payment_date',
        ]


class SaleSerializer(serializers.ModelSerializer):
    items = SaleItemSerializer(many=True, read_only=True)
    mpesa_payments = MpesaPaymentSerializer(many=True, read_only=True)
    profit = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)

    class Meta:
        model = Sale
        fields = [
            'id', 'shop', 'cashier', 'cashier_name', 'shift', 'customer', 'customer_name',
            'customer_phone', 'currency', 'subtotal', 'tax_amount',
            'total_amount', 'total_cost', 'profit', 'payment_method',
            'status', 'receipt_id', 'notes', 'created_at', 'items', 'mpesa_payments',
        ]


class CheckoutItemInputSerializer(serializers.Serializer):
    product_id = serializers.IntegerField()
    quantity = serializers.IntegerField(min_value=1)


class CheckoutSerializer(serializers.Serializer):
    items = CheckoutItemInputSerializer(many=True, allow_empty=False)
    payment_method = serializers.ChoiceField(choices=['cash', 'mpesa'], default='cash')
    customer_id = serializers.IntegerField(required=False, allow_null=True)
    customer_name = serializers.CharField(max_length=120, required=False, allow_blank=True, default='Walk-in Customer')
    customer_phone = serializers.CharField(max_length=20, required=False, allow_blank=True, default='')
    cashier_name = serializers.CharField(max_length=100, required=False, allow_blank=True, default='Cashier')
    notes = serializers.CharField(required=False, allow_blank=True, default='')


class LoanRepaymentSerializer(serializers.ModelSerializer):
    customer_name = serializers.CharField(source='loan.customer.name', read_only=True)
    loan_amount = serializers.DecimalField(source='loan.amount', max_digits=12, decimal_places=2, read_only=True)
    loan_status = serializers.CharField(source='loan.status', read_only=True)
    loan_outstanding = serializers.DecimalField(source='loan.outstanding_amount', max_digits=12, decimal_places=2, read_only=True)

    class Meta:
        model = LoanRepayment
        fields = [
            'id', 'loan', 'customer_name', 'loan_amount', 'loan_status', 'loan_outstanding',
            'amount_paid', 'payment_date', 'payment_method', 'notes', 'recorded_by', 'created_at',
        ]


class LoanSerializer(serializers.ModelSerializer):
    customer_name = serializers.CharField(source='customer.name', read_only=True)
    customer_phone = serializers.CharField(source='customer.phone', read_only=True)
    customer_masked_id = serializers.CharField(source='customer.masked_national_id', read_only=True)
    outstanding_amount = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)
    repayments = LoanRepaymentSerializer(many=True, read_only=True)

    class Meta:
        model = Loan
        fields = [
            'id', 'shop', 'customer', 'customer_name', 'customer_phone', 'customer_masked_id',
            'sale', 'loan_type', 'amount', 'amount_paid', 'outstanding_amount',
            'date_lent', 'due_date', 'status', 'notes', 'recorded_by',
            'created_at', 'updated_at', 'repayments',
        ]
        read_only_fields = ['amount_paid', 'status']


class CustomerSerializer(serializers.ModelSerializer):
    masked_national_id = serializers.CharField(read_only=True)
    id_image_url = serializers.SerializerMethodField()
    total_borrowed = serializers.SerializerMethodField()
    outstanding_balance = serializers.SerializerMethodField()
    loan_count = serializers.SerializerMethodField()

    class Meta:
        model = Customer
        fields = [
            'id', 'shop', 'name', 'national_id', 'masked_national_id',
            'phone', 'email', 'address', 'id_image', 'id_image_url',
            'id_consent_given', 'notes', 'total_borrowed', 'outstanding_balance',
            'loan_count', 'created_at', 'updated_at',
        ]

    def get_id_image_url(self, obj):
        request = self.context.get('request')
        if obj.id_image:
            url = obj.id_image.url
            return request.build_absolute_uri(url) if request else url
        return ''

    def get_total_borrowed(self, obj):
        total = obj.loans.aggregate(total=Sum('amount'))['total'] or Decimal('0.00')
        return float(total)

    def get_outstanding_balance(self, obj):
        total_lent = obj.loans.aggregate(total=Sum('amount'))['total'] or Decimal('0.00')
        total_paid = obj.loans.aggregate(total=Sum('amount_paid'))['total'] or Decimal('0.00')
        return float(max(Decimal('0.00'), total_lent - total_paid))

    def get_loan_count(self, obj):
        return obj.loans.count()
