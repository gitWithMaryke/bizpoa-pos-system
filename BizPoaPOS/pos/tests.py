from datetime import date, timedelta
from decimal import Decimal
import io
from unittest.mock import MagicMock, patch

from PIL import Image
from django.contrib.auth.models import User
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase
from rest_framework.test import APIClient

from pos.models import Category, Customer, Expense, Loan, Product, Purchase, Sale, Shop, ShopSetting, Supplier


class BizPoaPosApiTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        ShopSetting.get_active()
        self.shop = Shop.get_default()
        self.cat = Category.objects.create(shop=self.shop, name='Cookware')
        self.product = Product.objects.create(
            shop=self.shop,
            name='Steel Pan',
            barcode='12345678',
            category=self.cat,
            price=Decimal('500.00'),
            cost_price=Decimal('300.00'),
            stock=10,
        )

    def test_product_list_and_barcode_lookup(self):
        res = self.client.get('/api/products/')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(len(res.json()), 1)

        res_bc = self.client.get('/api/products/by-barcode/?code=12345678')
        self.assertEqual(res_bc.status_code, 200)
        self.assertEqual(res_bc.json()['name'], 'Steel Pan')

    def test_cash_checkout_deducts_stock_and_records_ksh_sale(self):
        res = self.client.post(
            '/api/sales/checkout/',
            {
                'payment_method': 'cash',
                'customer_name': 'Alice',
                'items': [{'product_id': self.product.id, 'quantity': 2}],
            },
            format='json',
        )
        self.assertEqual(res.status_code, 201)
        data = res.json()
        self.assertEqual(data['sale']['status'], 'paid')
        self.assertEqual(data['sale']['currency'], 'KSH')
        self.assertEqual(Decimal(data['sale']['total_amount']), Decimal('1000.00'))
        self.product.refresh_from_db()
        self.assertEqual(self.product.stock, 8)

    def test_card_payment_rejected(self):
        res = self.client.post(
            '/api/sales/checkout/',
            {
                'payment_method': 'card',
                'items': [{'product_id': self.product.id, 'quantity': 1}],
            },
            format='json',
        )
        self.assertEqual(res.status_code, 400)

    @patch('pos.services.MpesaClient')
    def test_mpesa_checkout_calls_daraja_stk_push(self, mock_client_cls):
        mock_resp = MagicMock()
        mock_resp.response_code = '0'
        mock_resp.checkout_request_id = 'ws_CO_TEST_999'
        mock_resp.merchant_request_id = 'mr_TEST_999'
        mock_resp.customer_message = 'Success. Request accepted for processing'
        mock_resp.response_description = 'Success'
        mock_client_cls.return_value.stk_push.return_value = mock_resp

        res = self.client.post(
            '/api/sales/checkout/',
            {
                'payment_method': 'mpesa',
                'customer_name': 'Brian',
                'customer_phone': '0712345678',
                'items': [{'product_id': self.product.id, 'quantity': 1}],
            },
            format='json',
        )
        self.assertEqual(res.status_code, 201)
        data = res.json()
        self.assertEqual(data['mpesa']['checkout_request_id'], 'ws_CO_TEST_999')
        self.assertEqual(Sale.objects.count(), 1)
        mock_client_cls.return_value.stk_push.assert_called_once()

        cb_res = self.client.post(
            '/api/mpesa/callback/',
            {
                'Body': {
                    'stkCallback': {
                        'CheckoutRequestID': 'ws_CO_TEST_999',
                        'ResultCode': 0,
                        'ResultDesc': 'The service request is processed successfully.',
                        'CallbackMetadata': {
                            'Item': [{'Name': 'MpesaReceiptNumber', 'Value': 'UJK999RCPT'}]
                        },
                    }
                }
            },
            format='json',
        )
        self.assertEqual(cb_res.status_code, 200)
        sale = Sale.objects.first()
        self.assertEqual(sale.status, 'paid')
        self.assertEqual(sale.receipt_id, 'UJK999RCPT')

    def test_suppliers_purchases_expenses_and_finances(self):
        sup_res = self.client.post(
            '/api/suppliers/',
            {'name': 'Nairobi Wholesalers', 'phone': '0722000111', 'location': 'Gikomba'},
            format='json',
        )
        self.assertEqual(sup_res.status_code, 201)
        sup_id = sup_res.json()['id']

        pur_res = self.client.post(
            '/api/purchases/',
            {
                'supplier_id': sup_id,
                'payment_method': 'mpesa',
                'items': [{'product_id': self.product.id, 'quantity': 5, 'unit_cost': '280.00'}],
            },
            format='json',
        )
        self.assertEqual(pur_res.status_code, 201)
        self.product.refresh_from_db()
        self.assertEqual(self.product.stock, 15)
        self.assertEqual(Purchase.objects.count(), 1)

        exp_res = self.client.post(
            '/api/expenses/',
            {'title': 'Electricity', 'category': 'Utilities', 'amount': '200.00', 'payment_method': 'cash'},
            format='json',
        )
        self.assertEqual(exp_res.status_code, 201)
        self.assertEqual(Expense.objects.count(), 1)

        dash_res = self.client.get('/api/dashboard/summary/')
        self.assertEqual(dash_res.status_code, 200)
        body = dash_res.json()
        self.assertEqual(body['currency'], 'KES')
        self.assertIn('finances', body)
        self.assertEqual(body['finances']['total_expenses'], 200.0)
        self.assertEqual(body['finances']['total_purchases'], 1400.0)

    def test_admin_can_create_shop_and_account_and_scope_data(self):
        admin = User.objects.create_superuser('superadmin', 'admin@bizpoa.co.ke', 'pass1234')
        self.client.force_authenticate(user=admin)
        res = self.client.post(
            '/api/shops/create-account/',
            {
                'shop_name': 'Mama Njeri Duka',
                'username': 'njeri',
                'password': 'password123',
                'mpesa_paybill': '5012345',
            },
            format='json',
        )
        self.assertEqual(res.status_code, 201)
        new_shop_id = res.json()['shop']['id']

        prod_res = self.client.get('/api/products/', HTTP_X_SHOP_ID=str(new_shop_id))
        self.assertEqual(prod_res.status_code, 200)
        self.assertEqual(len(prod_res.json()), 0)

    def test_product_create_and_edit_sync(self):
        create_res = self.client.post(
            '/api/products/',
            {
                'name': 'Maize Flour 2kg',
                'price': '210.00',
                'cost_price': '165.00',
                'stock': 25,
                'category_name': 'Groceries',
                'barcode': '616110099999',
            },
        )
        self.assertEqual(create_res.status_code, 201)
        pid = create_res.json()['id']

        patch_res = self.client.patch(
            f'/api/products/{pid}/',
            {'price': '230.00', 'stock': 30, 'category_name': 'Staples'},
        )
        self.assertEqual(patch_res.status_code, 200)
        self.assertEqual(Decimal(patch_res.json()['price']), Decimal('230.00'))
        self.assertEqual(patch_res.json()['stock'], 30)
        self.assertEqual(patch_res.json()['category_name'], 'Staples')

    def test_customer_scan_id_masking_and_loans_repayment(self):
        buf = io.BytesIO()
        Image.new('RGB', (120, 80), color=(20, 40, 80)).save(buf, format='JPEG')
        buf.seek(0)
        img_file = SimpleUploadedFile('id_34567890.jpg', buf.read(), content_type='image/jpeg')

        scan_res = self.client.post('/api/customers/scan-id/', {'id_image': img_file})
        self.assertEqual(scan_res.status_code, 200)
        self.assertEqual(scan_res.json()['detected_national_id'], '34567890')

        cust_res = self.client.post(
            '/api/customers/',
            {'name': 'Grace Wanjiku', 'national_id': '34567890', 'phone': '0712345678', 'id_consent_given': True},
            format='json',
        )
        self.assertEqual(cust_res.status_code, 201)
        cust_data = cust_res.json()
        self.assertEqual(cust_data['masked_national_id'], '****7890')

        loan_res = self.client.post(
            '/api/loans/',
            {
                'customer': cust_data['id'],
                'loan_type': 'cash',
                'amount': '5000.00',
                'due_date': (date.today() + timedelta(days=7)).isoformat(),
            },
            format='json',
        )
        self.assertEqual(loan_res.status_code, 201)
        loan_id = loan_res.json()['id']
        self.assertEqual(loan_res.json()['status'], 'pending')

        rep1 = self.client.post(
            f'/api/loans/{loan_id}/repayments/',
            {'amount_paid': '2000.00', 'payment_method': 'cash'},
            format='json',
        )
        self.assertEqual(rep1.status_code, 201)
        self.assertEqual(rep1.json()['loan']['status'], 'partial')
        self.assertEqual(Decimal(rep1.json()['loan']['outstanding_amount']), Decimal('3000.00'))

        rep2 = self.client.post(
            f'/api/loans/{loan_id}/repayments/',
            {'amount_paid': '3000.00', 'payment_method': 'mpesa'},
            format='json',
        )
        self.assertEqual(rep2.status_code, 201)
        self.assertEqual(rep2.json()['loan']['status'], 'paid')
        self.assertEqual(Decimal(rep2.json()['loan']['outstanding_amount']), Decimal('0.00'))

    def test_receiving_order_with_tax_uom_and_supplier(self):
        sup_res = self.client.post(
            '/api/suppliers/',
            {'name': 'Mombasa Traders', 'phone': '0711222333', 'location': 'Mombasa Road'},
            format='json',
        )
        self.assertEqual(sup_res.status_code, 201)
        sup_id = sup_res.json()['id']

        rec_res = self.client.post(
            '/api/purchases/',
            {
                'supplier_id': sup_id,
                'purchase_order_no': 'PO-1001',
                'reference_no': 'INV-998',
                'warehouse': 'Main Warehouse',
                'use_centralized_warehouse': True,
                'invoice_date': date.today().isoformat(),
                'payment_method': 'mpesa',
                'items': [
                    {
                        'product_id': self.product.id,
                        'quantity': 4,
                        'unit_cost': '250.00',
                        'unit_of_measure': 'Carton',
                        'tax_rate': '16.00',
                    }
                ],
            },
            format='json',
        )
        self.assertEqual(rec_res.status_code, 201)
        data = rec_res.json()
        self.assertEqual(data['purchase_order_no'], 'PO-1001')
        self.assertEqual(Decimal(data['subtotal']), Decimal('1000.00'))
        self.assertEqual(Decimal(data['tax_amount']), Decimal('160.00'))
        self.assertEqual(Decimal(data['total_amount']), Decimal('1160.00'))
        self.product.refresh_from_db()
        self.assertEqual(self.product.stock, 14)
        self.assertEqual(self.product.supplier_id, sup_id)

    def test_product_relative_image_url_and_seed_pos(self):
        from django.core.management import call_command

        create_res = self.client.post(
            '/api/products/',
            {
                'name': 'Pembe Maize Flour 2kg',
                'price': '160.00',
                'cost_price': '140.00',
                'stock': 20,
                'category_name': 'Groceries',
                'barcode': '616110000299',
                'image_url': '/products/pembe-maize-flour-2kg.jpg',
            },
        )
        self.assertEqual(create_res.status_code, 201)
        self.assertEqual(create_res.json()['display_image'], '/products/pembe-maize-flour-2kg.jpg')

        patch_res = self.client.patch(
            f"/api/products/{create_res.json()['id']}/",
            {'price': '165.00', 'image_url': '/products/jogoo-maize-flour-2kg.jpg'},
        )
        self.assertEqual(patch_res.status_code, 200)
        self.assertEqual(patch_res.json()['display_image'], '/products/jogoo-maize-flour-2kg.jpg')

        call_command('seed_pos')
        self.assertEqual(Product.objects.filter(shop=self.shop, barcode__startswith='6161100002').count(), 18)

    def test_shop_owner_case_insensitive_login_logout_and_scoped_django_admin(self):
        superadmin = User.objects.create_superuser('superadmin2', 'super2@bizpoa.co.ke', 'pass1234')
        self.client.force_authenticate(user=superadmin)
        res = self.client.post(
            '/api/shops/create-account/',
            {
                'shop_name': 'Verom Shop',
                'username': 'verom',
                'password': 'VeromPass123!',
                'location': 'Nakuru',
            },
            format='json',
        )
        self.assertEqual(res.status_code, 201)
        verom_shop_id = res.json()['shop']['id']

        verom = User.objects.get(username='verom')
        self.assertTrue(verom.is_staff)
        self.assertFalse(verom.is_superuser)
        self.assertFalse(verom.has_perm('auth.view_user'))
        self.assertFalse(verom.has_perm('pos.view_shopsetting'))
        self.assertFalse(verom.has_perm('pos.add_shop'))
        self.assertTrue(verom.has_perm('pos.view_product'))

        # Case-insensitive login on API
        self.client.force_authenticate(user=None)
        login_res = self.client.post(
            '/api/auth/login/',
            {'username': 'Verom', 'password': 'VeromPass123!'},
            format='json',
        )
        self.assertEqual(login_res.status_code, 200)
        token = login_res.json()['token']
        self.assertEqual(len(login_res.json()['shops']), 1)
        self.assertEqual(login_res.json()['shops'][0]['id'], verom_shop_id)

        # Shop owner cannot see default shop's products in API
        verom_prods = self.client.get('/api/products/', HTTP_AUTHORIZATION=f'Token {token}')
        self.assertEqual(verom_prods.status_code, 200)
        self.assertEqual(len(verom_prods.json()), 0)

        # Shop owner can log in to Django Admin (/admin/) for their shop only, not User or ShopSetting
        from django.test import Client
        web = Client()
        self.assertTrue(web.login(username='verom', password='VeromPass123!'))
        self.assertEqual(web.get('/admin/pos/product/').status_code, 200)
        self.assertNotContains(web.get('/admin/pos/product/'), 'Steel Pan')
        self.assertEqual(web.get('/admin/auth/user/').status_code, 403)
        self.assertEqual(web.get('/admin/pos/shopsetting/').status_code, 403)

        # Logout invalidates token
        logout_res = self.client.post('/api/auth/logout/', {}, HTTP_AUTHORIZATION=f'Token {token}')
        self.assertEqual(logout_res.status_code, 200)
        me_after = self.client.get('/api/auth/me/', HTTP_AUTHORIZATION=f'Token {token}')
        self.assertEqual(me_after.status_code, 401)
        me_anon = self.client.get('/api/auth/me/')
        self.assertIsNone(me_anon.json()['user'])
