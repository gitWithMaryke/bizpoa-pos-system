from datetime import timedelta
from decimal import Decimal
from django.contrib.auth.models import User
from django.core.management.base import BaseCommand
from django.utils import timezone
from pos.models import (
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


class Command(BaseCommand):
    help = 'Seed BizPoa POS with default shop, categories, products, suppliers, expenses, sample sales, and admin user.'

    def handle(self, *args, **options):
        ShopSetting.get_active()
        shop = Shop.get_default()

        admin_user, created = User.objects.get_or_create(
            username='admin',
            defaults={'email': 'admin@bizpoapos.com', 'is_staff': True, 'is_superuser': True},
        )
        if created:
            admin_user.set_password('admin123')
            admin_user.save()
            self.stdout.write(self.style.SUCCESS('Created Django admin user: admin / admin123'))

        if not shop.owner:
            shop.owner = admin_user
            shop.save(update_fields=['owner'])

        cat_names = ['Bowl', 'Pan', 'Beverages', 'Electronics', 'Groceries']
        categories = {}
        for name in cat_names:
            cat, _ = Category.objects.get_or_create(shop=shop, name=name)
            categories[name] = cat

        sample_products = [
            {
                'name': 'Yellow Bowl',
                'description': 'A yellow shiny brand new ceramic serving bowl',
                'barcode': '616110000101',
                'category': categories['Bowl'],
                'tags': 'bowl,kitchen,ceramic',
                'price': Decimal('200.00'),
                'cost_price': Decimal('110.00'),
                'stock': 17,
                'image_url': 'https://images.unsplash.com/photo-1610701596007-11502861dcfa?auto=format&fit=crop&w=500&q=80',
            },
            {
                'name': 'Non-Stick Pan',
                'description': 'Black heavy-duty cooking pan for home & restaurant kitchens',
                'barcode': '616110000102',
                'category': categories['Pan'],
                'tags': 'pan,cookware,kitchen',
                'price': Decimal('500.00'),
                'cost_price': Decimal('320.00'),
                'stock': 2,
                'image_url': '',
            },
            {
                'name': 'Kenyan AA Coffee Beans (500g)',
                'description': 'Single-origin roasted Arabica coffee beans',
                'barcode': '616110000103',
                'category': categories['Beverages'],
                'tags': 'coffee,local,kenya',
                'price': Decimal('850.00'),
                'cost_price': Decimal('520.00'),
                'stock': 24,
                'image_url': 'https://images.unsplash.com/photo-1559056199-641a0ac8b55e?auto=format&fit=crop&w=500&q=80',
            },
            {
                'name': 'Wireless Barcode Scanner',
                'description': '2.4GHz USB & Bluetooth handheld retail scanner',
                'barcode': '616110000104',
                'category': categories['Electronics'],
                'tags': 'scanner,pos,hardware',
                'price': Decimal('4200.00'),
                'cost_price': Decimal('2900.00'),
                'stock': 4,
                'image_url': 'https://images.unsplash.com/photo-1563013544-824ae1b704d3?auto=format&fit=crop&w=500&q=80',
            },
            {
                'name': 'Organic Acacia Honey (1kg)',
                'description': 'Pure natural honey jar for Kenyan retail shelves',
                'barcode': '616110000105',
                'category': categories['Groceries'],
                'tags': 'honey,organic,grocery',
                'price': Decimal('1250.00'),
                'cost_price': Decimal('800.00'),
                'stock': 14,
                'image_url': 'https://images.unsplash.com/photo-1587049352846-4a222e784d38?auto=format&fit=crop&w=500&q=80',
            },
            {
                'name': 'Glass Serving Bowl Set',
                'description': 'Clear tempered glass mixing and salad bowls (3 pcs)',
                'barcode': '616110000106',
                'category': categories['Bowl'],
                'tags': 'bowl,glass,dining',
                'price': Decimal('1450.00'),
                'cost_price': Decimal('950.00'),
                'stock': 9,
                'image_url': 'https://images.unsplash.com/photo-1578749556568-bc2c40e68b61?auto=format&fit=crop&w=500&q=80',
            },
        ]

        created_products = []
        for pdata in sample_products:
            prod, _ = Product.objects.get_or_create(shop=shop, barcode=pdata['barcode'], defaults={**pdata, 'shop': shop})
            created_products.append(prod)

        if Supplier.objects.filter(shop=shop).count() == 0:
            sup = Supplier.objects.create(
                shop=shop,
                name='Kamukunji Wholesale Distributors',
                phone='0722111222',
                location='Nairobi CBD',
                notes='Main cookware and household supplier',
            )
            Supplier.objects.create(
                shop=shop,
                name='Kiambu Farm Direct',
                phone='0733444555',
                location='Kiambu Town',
                notes='Coffee and honey supplier',
            )
            purchase = Purchase.objects.create(
                shop=shop,
                supplier=sup,
                supplier_name=sup.name,
                reference_no='PO-2026-001',
                currency='KSH',
                total_amount=Decimal('2200.00'),
                payment_method='mpesa',
                status='received',
                recorded_by='admin',
            )
            PurchaseItem.objects.create(
                purchase=purchase,
                product=created_products[0],
                product_name=created_products[0].name,
                unit_cost=Decimal('110.00'),
                quantity=20,
                line_total=Decimal('2200.00'),
            )

        if Expense.objects.filter(shop=shop).count() == 0:
            Expense.objects.create(
                shop=shop,
                title='Shop Electricity Token (KPLC)',
                category='Utilities',
                currency='KSH',
                amount=Decimal('500.00'),
                payment_method='mpesa',
                recorded_by='admin',
            )
            Expense.objects.create(
                shop=shop,
                title='Bodaboda Stock Delivery',
                category='Transport',
                currency='KSH',
                amount=Decimal('300.00'),
                payment_method='cash',
                recorded_by='admin',
            )

        if Sale.objects.filter(shop=shop).count() == 0:
            now = timezone.now()
            shift = Shift.objects.create(shop=shop, cashier_name='admin', opening_cash=Decimal('2000.00'), is_open=True)
            sample_orders = [
                (0, 'cash', 'paid', 'CASH-2026112701', [(created_products[1], 1), (created_products[0], 1)]),
                (0, 'mpesa', 'paid', 'UJK82910PL', [(created_products[2], 2)]),
                (1, 'mpesa', 'paid', 'UJK82909XY', [(created_products[4], 1)]),
                (2, 'cash', 'paid', 'CASH-991023', [(created_products[3], 1)]),
                (3, 'cash', 'pending', '', [(created_products[5], 1)]),
                (4, 'mpesa', 'paid', 'UJK82888AB', [(created_products[0], 3), (created_products[1], 1)]),
            ]
            for days_ago, method, st, receipt, items in sample_orders:
                subtotal = sum(p.price * q for p, q in items)
                total_cost = sum(p.cost_price * q for p, q in items)
                sale = Sale.objects.create(
                    shop=shop,
                    cashier_name='admin',
                    shift=shift,
                    customer_name='Walk-in Customer',
                    customer_phone='254712345678' if method == 'mpesa' else '',
                    currency='KSH',
                    subtotal=subtotal,
                    tax_amount=Decimal('0.00'),
                    total_amount=subtotal,
                    total_cost=total_cost,
                    payment_method=method,
                    status=st,
                    receipt_id=receipt,
                )
                Sale.objects.filter(pk=sale.pk).update(created_at=now - timedelta(days=days_ago))
                for p, q in items:
                    SaleItem.objects.create(
                        sale=sale,
                        product=p,
                        product_name=p.name,
                        unit_price=p.price,
                        unit_cost=p.cost_price,
                        quantity=q,
                        line_total=p.price * q,
                    )
                if method == 'mpesa':
                    MpesaPayment.objects.create(
                        shop=shop,
                        sale=sale,
                        customer_name='Walk-in Customer',
                        phone_number='254712345678',
                        amount=subtotal,
                        checkout_request_id=f'ws_CO_SEED_{sale.id}',
                        mpesa_receipt_number=receipt,
                        status='Paid' if st == 'paid' else 'Pending',
                        response_description='Success. Request accepted for processing',
                    )

        if Customer.objects.filter(shop=shop).count() == 0:
            today = timezone.localdate()
            c1 = Customer.objects.create(
                shop=shop, name='Grace Wanjiku', national_id='34567890', phone='0712345678', id_consent_given=True
            )
            c2 = Customer.objects.create(
                shop=shop, name='John Mwangi', national_id='27890123', phone='0703987654', id_consent_given=True
            )
            c3 = Customer.objects.create(
                shop=shop, name='Mary Atieno', national_id='31234567', phone='0721111222', id_consent_given=True
            )
            c4 = Customer.objects.create(
                shop=shop, name='Peter Kimani', national_id='29876543', phone='0718222333', id_consent_given=True
            )

            Loan.objects.create(
                shop=shop,
                customer=c1,
                loan_type='cash',
                amount=Decimal('5000.00'),
                date_lent=today - timedelta(days=9),
                due_date=today + timedelta(days=5),
                notes='Stock & household credit',
                recorded_by='admin',
            )
            Loan.objects.create(
                shop=shop,
                customer=c2,
                loan_type='goods',
                amount=Decimal('3000.00'),
                date_lent=today - timedelta(days=12),
                due_date=today + timedelta(days=2),
                notes='Groceries on credit',
                recorded_by='admin',
            )
            l3 = Loan.objects.create(
                shop=shop,
                customer=c3,
                loan_type='cash',
                amount=Decimal('2000.00'),
                date_lent=today - timedelta(days=15),
                due_date=today - timedelta(days=1),
                notes='Settled in full',
                recorded_by='admin',
            )
            LoanRepayment.objects.create(
                loan=l3,
                amount_paid=Decimal('2000.00'),
                payment_date=today - timedelta(days=2),
                payment_method='mpesa',
                notes='Full repayment via M-Pesa',
                recorded_by='admin',
            )

        self.stdout.write(self.style.SUCCESS('BizPoa POS demo data seeded successfully.'))
