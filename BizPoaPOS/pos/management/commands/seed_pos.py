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

        legacy_barcodes = [
            '616110000101',
            '616110000102',
            '616110000103',
            '616110000104',
            '616110000105',
            '616110000106',
        ]
        Product.objects.filter(shop=shop, barcode__in=legacy_barcodes).delete()
        for legacy_cat in ('Bowl', 'Pan', 'Electronics'):
            Category.objects.filter(shop=shop, name=legacy_cat, products__isnull=True).delete()

        cat_names = [
            'Groceries',
            'Fresh & Dairy',
            'Beverages',
            'Personal Care',
            'Household',
            'Stationery',
        ]
        categories = {}
        for name in cat_names:
            cat, _ = Category.objects.get_or_create(shop=shop, name=name)
            categories[name] = cat

        sample_products = [
            {
                'name': 'Pembe Maize Flour 2kg',
                'description': 'Fortified white sifted maize meal flour (2kg packet)',
                'barcode': '616110000201',
                'category': categories['Groceries'],
                'tags': 'flour,maize,unga,groceries',
                'price': Decimal('160.00'),
                'cost_price': Decimal('140.00'),
                'stock': 30,
                'image_url': '/products/pembe-maize-flour-2kg.jpg',
            },
            {
                'name': 'Jogoo Maize Flour 2kg',
                'description': 'Jogoo fortified sifted white maize meal (2kg packet)',
                'barcode': '616110000202',
                'category': categories['Groceries'],
                'tags': 'flour,maize,jogoo,groceries',
                'price': Decimal('165.00'),
                'cost_price': Decimal('145.00'),
                'stock': 28,
                'image_url': '/products/jogoo-maize-flour-2kg.jpg',
            },
            {
                'name': 'White Sugar 1kg',
                'description': 'Pure refined white cane sugar (1kg pack)',
                'barcode': '616110000203',
                'category': categories['Groceries'],
                'tags': 'sugar,sweetener,groceries',
                'price': Decimal('160.00'),
                'cost_price': Decimal('145.00'),
                'stock': 25,
                'image_url': '/products/white-sugar-1kg.jpg',
            },
            {
                'name': 'Rice 1kg',
                'description': 'Long-grain aromatic white rice (1kg pack)',
                'barcode': '616110000204',
                'category': categories['Groceries'],
                'tags': 'rice,staple,groceries',
                'price': Decimal('190.00'),
                'cost_price': Decimal('160.00'),
                'stock': 24,
                'image_url': '/products/rice-1kg.jpg',
            },
            {
                'name': 'Cooking Oil 1L',
                'description': 'Refined vegetable cooking oil (1 liter bottle)',
                'barcode': '616110000205',
                'category': categories['Groceries'],
                'tags': 'oil,cooking,kitchen,groceries',
                'price': Decimal('320.00'),
                'cost_price': Decimal('280.00'),
                'stock': 20,
                'image_url': '/products/cooking-oil-1l.jpg',
            },
            {
                'name': 'Salt 1kg',
                'description': 'Iodized fine table salt (1kg pack)',
                'barcode': '616110000206',
                'category': categories['Groceries'],
                'tags': 'salt,seasoning,groceries',
                'price': Decimal('45.00'),
                'cost_price': Decimal('35.00'),
                'stock': 35,
                'image_url': '/products/salt-1kg.jpg',
            },
            {
                'name': 'Bread 400g',
                'description': 'Fresh soft sliced white sandwich bread loaf (400g)',
                'barcode': '616110000207',
                'category': categories['Fresh & Dairy'],
                'tags': 'bread,bakery,fresh,dairy',
                'price': Decimal('65.00'),
                'cost_price': Decimal('55.00'),
                'stock': 18,
                'image_url': '/products/bread-400g.jpg',
            },
            {
                'name': 'Fresh Milk 500ml',
                'description': 'Pasteurized whole fresh milk (500ml carton)',
                'barcode': '616110000208',
                'category': categories['Fresh & Dairy'],
                'tags': 'milk,dairy,fresh',
                'price': Decimal('55.00'),
                'cost_price': Decimal('45.00'),
                'stock': 32,
                'image_url': '/products/fresh-milk-500ml.jpg',
            },
            {
                'name': 'Eggs (tray of 30)',
                'description': 'Farm fresh brown eggs (tray of 30)',
                'barcode': '616110000209',
                'category': categories['Fresh & Dairy'],
                'tags': 'eggs,tray,fresh,dairy',
                'price': Decimal('450.00'),
                'cost_price': Decimal('400.00'),
                'stock': 12,
                'image_url': '/products/eggs-tray-30.jpg',
            },
            {
                'name': 'Bottled Water 500ml',
                'description': 'Pure still mineral drinking water (500ml bottle)',
                'barcode': '616110000210',
                'category': categories['Beverages'],
                'tags': 'water,drink,beverages',
                'price': Decimal('35.00'),
                'cost_price': Decimal('25.00'),
                'stock': 48,
                'image_url': '/products/bottled-water-500ml.jpg',
            },
            {
                'name': 'Soda 500ml',
                'description': 'Chilled carbonated soft drink (500ml PET bottle)',
                'barcode': '616110000211',
                'category': categories['Beverages'],
                'tags': 'soda,soft drink,beverages',
                'price': Decimal('60.00'),
                'cost_price': Decimal('45.00'),
                'stock': 36,
                'image_url': '/products/soda-500ml.jpg',
            },
            {
                'name': 'Bar Soap',
                'description': 'Multi-purpose laundry and bath bar soap',
                'barcode': '616110000212',
                'category': categories['Personal Care'],
                'tags': 'soap,hygiene,personal care',
                'price': Decimal('70.00'),
                'cost_price': Decimal('55.00'),
                'stock': 30,
                'image_url': '/products/bar-soap.jpg',
            },
            {
                'name': 'Toothpaste',
                'description': 'Fresh mint fluoride cavity-protection toothpaste',
                'barcode': '616110000213',
                'category': categories['Personal Care'],
                'tags': 'toothpaste,oral care,personal care',
                'price': Decimal('130.00'),
                'cost_price': Decimal('100.00'),
                'stock': 22,
                'image_url': '/products/toothpaste.jpg',
            },
            {
                'name': 'Tissue Paper',
                'description': 'Soft quilted toilet tissue paper roll',
                'barcode': '616110000214',
                'category': categories['Household'],
                'tags': 'tissue,toilet paper,household',
                'price': Decimal('50.00'),
                'cost_price': Decimal('35.00'),
                'stock': 40,
                'image_url': '/products/tissue-paper.jpg',
            },
            {
                'name': 'Washing Powder 1kg',
                'description': 'High-foam stain-removing laundry detergent powder (1kg)',
                'barcode': '616110000215',
                'category': categories['Household'],
                'tags': 'detergent,washing powder,laundry,household',
                'price': Decimal('180.00'),
                'cost_price': Decimal('150.00'),
                'stock': 20,
                'image_url': '/products/washing-powder-1kg.jpg',
            },
            {
                'name': 'Exercise Book',
                'description': 'Ruled school exercise notebook (A5)',
                'barcode': '616110000216',
                'category': categories['Stationery'],
                'tags': 'book,notebook,school,stationery',
                'price': Decimal('50.00'),
                'cost_price': Decimal('35.00'),
                'stock': 50,
                'image_url': '/products/exercise-book.jpg',
            },
            {
                'name': 'Bic Pen',
                'description': 'Smooth-writing blue ballpoint pen',
                'barcode': '616110000217',
                'category': categories['Stationery'],
                'tags': 'pen,bic,writing,stationery',
                'price': Decimal('25.00'),
                'cost_price': Decimal('15.00'),
                'stock': 60,
                'image_url': '/products/bic-pen.jpg',
            },
        ]

        created_products = []
        for pdata in sample_products:
            prod, _ = Product.objects.update_or_create(
                shop=shop,
                barcode=pdata['barcode'],
                defaults={**pdata, 'shop': shop, 'is_active': True},
            )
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
                total_amount=Decimal('2800.00'),
                payment_method='mpesa',
                status='received',
                recorded_by='admin',
            )
            PurchaseItem.objects.create(
                purchase=purchase,
                product=created_products[0],
                product_name=created_products[0].name,
                unit_cost=Decimal('140.00'),
                quantity=20,
                line_total=Decimal('2800.00'),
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
                (0, 0, 15, 'cash', 'paid', 'CASH-2026112701', [(created_products[0], 2), (created_products[7], 2)]),
                (0, 1, 42, 'mpesa', 'paid', 'UJK82910PL', [(created_products[4], 1), (created_products[2], 2)]),
                (1, 3, 18, 'mpesa', 'paid', 'UJK82909XY', [(created_products[8], 1), (created_products[6], 2)]),
                (2, 5, 27, 'cash', 'paid', 'CASH-991023', [(created_products[14], 2), (created_products[3], 1)]),
                (3, 2, 11, 'cash', 'pending', '', [(created_products[12], 1), (created_products[13], 2)]),
                (4, 4, 36, 'mpesa', 'paid', 'UJK82888AB', [(created_products[1], 3), (created_products[10], 2)]),
            ]
            for days_ago, hours_ago, mins_ago, method, st, receipt, items in sample_orders:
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
                Sale.objects.filter(pk=sale.pk).update(
                    created_at=now - timedelta(days=days_ago, hours=hours_ago, minutes=mins_ago)
                )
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
