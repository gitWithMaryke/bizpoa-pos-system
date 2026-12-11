from decimal import Decimal
from django.contrib.auth.models import User
from django.db import models
from django.utils import timezone
from django.utils.text import slugify


class Shop(models.Model):
    """Individual Kenyan retail shop / branch managed in BizPoa POS."""

    TRANSACTION_TYPE_CHOICES = [
        ('CustomerBuyGoodsOnline', 'Buy Goods Till (CustomerBuyGoodsOnline)'),
        ('CustomerPayBillOnline', 'Paybill (CustomerPayBillOnline)'),
    ]

    name = models.CharField(max_length=120)
    code = models.SlugField(max_length=120, unique=True, blank=True)
    tagline = models.CharField(max_length=200, default='Simple Kenyan Retail POS')
    location = models.CharField(max_length=150, blank=True, default='')
    phone = models.CharField(max_length=20, blank=True, default='')
    owner = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='owned_shops',
    )
    staff = models.ManyToManyField(User, blank=True, related_name='assigned_shops')
    tax_rate = models.DecimalField(max_digits=5, decimal_places=2, default=Decimal('0.00'))
    low_stock_threshold = models.PositiveIntegerField(default=5)
    mpesa_transaction_type = models.CharField(
        max_length=40,
        choices=TRANSACTION_TYPE_CHOICES,
        default='CustomerPayBillOnline',
    )
    mpesa_paybill = models.CharField(max_length=20, default='174379')
    mpesa_till_number = models.CharField(max_length=20, blank=True, default='')
    default_prompt_phone = models.CharField(max_length=20, blank=True, default='')
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['id']

    def save(self, *args, **kwargs):
        if not self.code:
            base = slugify(self.name) or 'shop'
            candidate = base
            idx = 1
            while Shop.objects.filter(code=candidate).exclude(pk=self.pk).exists():
                idx += 1
                candidate = f'{base}-{idx}'
            self.code = candidate
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.name} ({self.code})"

    @classmethod
    def get_default(cls):
        shop = cls.objects.filter(is_active=True).order_by('id').first()
        if shop:
            return shop
        setting = ShopSetting.objects.order_by('id').first()
        return cls.objects.create(
            name=setting.shop_name if setting else 'BizPoa POS',
            tagline=setting.shop_tagline if setting else 'Simple Kenyan Retail POS',
            tax_rate=setting.tax_rate if setting else Decimal('0.00'),
            low_stock_threshold=setting.low_stock_threshold if setting else 5,
            mpesa_paybill=setting.mpesa_paybill if setting else '174379',
        )


class ShopSetting(models.Model):
    """Store configuration supporting Kenyan KSH and Safaricom M-Pesa Daraja."""

    CURRENCY_CHOICES = [
        ('KSH', 'KSH - Kenyan Shilling'),
    ]

    TRANSACTION_TYPE_CHOICES = [
        ('CustomerBuyGoodsOnline', 'Buy Goods Till (CustomerBuyGoodsOnline)'),
        ('CustomerPayBillOnline', 'Paybill (CustomerPayBillOnline)'),
    ]

    shop_name = models.CharField(max_length=120, default='BizPoa POS')
    shop_tagline = models.CharField(max_length=200, default='Simple Kenyan Retail POS')
    currency_code = models.CharField(max_length=10, choices=CURRENCY_CHOICES, default='KSH')
    tax_rate = models.DecimalField(max_digits=5, decimal_places=2, default=Decimal('0.00'))
    low_stock_threshold = models.PositiveIntegerField(default=5)
    mpesa_transaction_type = models.CharField(
        max_length=40,
        choices=TRANSACTION_TYPE_CHOICES,
        default='CustomerPayBillOnline',
    )
    mpesa_paybill = models.CharField(max_length=20, default='174379', help_text='Store / Head Office Shortcode or Paybill')
    mpesa_till_number = models.CharField(max_length=20, blank=True, default='', help_text='Buy Goods Till Number (PartyB)')
    default_prompt_phone = models.CharField(max_length=20, blank=True, default='')
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = 'Shop Setting'
        verbose_name_plural = 'Shop Settings'

    def __str__(self):
        return f"{self.shop_name} (KSH)"

    @classmethod
    def get_active(cls):
        obj, _ = cls.objects.get_or_create(pk=1)
        if obj.currency_code != 'KSH':
            obj.currency_code = 'KSH'
            obj.save(update_fields=['currency_code'])
        return obj


class Category(models.Model):
    """Product category / filter chip."""

    shop = models.ForeignKey(Shop, on_delete=models.CASCADE, null=True, blank=True, related_name='categories')
    name = models.CharField(max_length=80)
    slug = models.SlugField(max_length=100, blank=True)

    class Meta:
        verbose_name_plural = 'Categories'
        ordering = ['name']
        unique_together = [('shop', 'name')]

    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = slugify(self.name)
        super().save(*args, **kwargs)

    def __str__(self):
        return self.name


class Product(models.Model):
    """Inventory item sold in a BizPoa POS shop."""

    shop = models.ForeignKey(Shop, on_delete=models.CASCADE, null=True, blank=True, related_name='products')
    name = models.CharField(max_length=150)
    description = models.TextField(blank=True, default='')
    barcode = models.CharField(max_length=64, blank=True, null=True)
    category = models.ForeignKey(
        Category,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='products',
    )
    tags = models.CharField(max_length=255, blank=True, default='', help_text='Comma-separated tags')
    price = models.DecimalField(max_digits=12, decimal_places=2)
    cost_price = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))
    stock = models.PositiveIntegerField(default=0)
    supplier = models.ForeignKey(
        'Supplier',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='products',
    )
    image = models.ImageField(upload_to='products/', blank=True, null=True)
    image_url = models.CharField(max_length=500, blank=True, default='')
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at']
        constraints = [
            models.UniqueConstraint(fields=['shop', 'barcode'], name='unique_shop_barcode'),
        ]

    def __str__(self):
        return f"{self.name} ({self.stock} in stock)"

    @property
    def is_low_stock(self):
        threshold = self.shop.low_stock_threshold if self.shop else 5
        return self.stock <= threshold

    @property
    def profit_per_unit(self):
        return self.price - self.cost_price


class Supplier(models.Model):
    """Wholesale supplier / vendor for stock purchases."""

    shop = models.ForeignKey(Shop, on_delete=models.CASCADE, null=True, blank=True, related_name='suppliers')
    name = models.CharField(max_length=150)
    phone = models.CharField(max_length=30, blank=True, default='')
    email = models.EmailField(blank=True, default='')
    location = models.CharField(max_length=150, blank=True, default='')
    notes = models.TextField(blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['name']

    def __str__(self):
        return self.name


class Purchase(models.Model):
    """Stock purchase order from a supplier."""

    PAYMENT_METHOD_CHOICES = [
        ('cash', 'Cash'),
        ('mpesa', 'M-Pesa'),
    ]

    STATUS_CHOICES = [
        ('received', 'Received'),
        ('pending', 'Pending'),
    ]

    shop = models.ForeignKey(Shop, on_delete=models.CASCADE, null=True, blank=True, related_name='purchases')
    supplier = models.ForeignKey(Supplier, on_delete=models.SET_NULL, null=True, blank=True, related_name='purchases')
    supplier_name = models.CharField(max_length=150, blank=True, default='Direct Supplier')
    supplier_address = models.CharField(max_length=200, blank=True, default='')
    purchase_order_no = models.CharField(max_length=60, blank=True, default='')
    reference_no = models.CharField(max_length=80, blank=True, default='')
    use_centralized_warehouse = models.BooleanField(default=True)
    warehouse = models.CharField(max_length=120, blank=True, default='Main Warehouse')
    invoice_date = models.DateField(null=True, blank=True)
    currency = models.CharField(max_length=10, default='KES')
    subtotal = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))
    tax_amount = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))
    total_amount = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))
    payment_method = models.CharField(max_length=20, choices=PAYMENT_METHOD_CHOICES, default='cash')
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='received')
    notes = models.TextField(blank=True, default='')
    recorded_by = models.CharField(max_length=100, default='Admin')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f"Purchase #{self.id} - {self.supplier_name} (KES {self.total_amount})"


class PurchaseItem(models.Model):
    """Line item in a stock purchase / receiving order."""

    purchase = models.ForeignKey(Purchase, on_delete=models.CASCADE, related_name='items')
    product = models.ForeignKey(Product, on_delete=models.SET_NULL, null=True, related_name='purchase_items')
    product_name = models.CharField(max_length=150)
    unit_of_measure = models.CharField(max_length=30, default='Piece')
    tax_rate = models.DecimalField(max_digits=5, decimal_places=2, default=Decimal('0.00'))
    tax_amount = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))
    unit_cost = models.DecimalField(max_digits=12, decimal_places=2)
    quantity = models.PositiveIntegerField(default=1)
    line_total = models.DecimalField(max_digits=12, decimal_places=2)

    def __str__(self):
        return f"{self.product_name} x{self.quantity}"


class Expense(models.Model):
    """Daily operating expense (rent, electricity, transport, wages, etc.)."""

    CATEGORY_CHOICES = [
        ('Rent', 'Rent'),
        ('Utilities', 'Utilities & Power'),
        ('Transport', 'Transport & Delivery'),
        ('Salaries', 'Staff Wages'),
        ('Supplies', 'Shop Supplies'),
        ('Other', 'Other'),
    ]

    PAYMENT_METHOD_CHOICES = [
        ('cash', 'Cash'),
        ('mpesa', 'M-Pesa'),
    ]

    shop = models.ForeignKey(Shop, on_delete=models.CASCADE, null=True, blank=True, related_name='expenses')
    title = models.CharField(max_length=150)
    category = models.CharField(max_length=40, choices=CATEGORY_CHOICES, default='Other')
    currency = models.CharField(max_length=10, default='KSH')
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    payment_method = models.CharField(max_length=20, choices=PAYMENT_METHOD_CHOICES, default='cash')
    notes = models.TextField(blank=True, default='')
    recorded_by = models.CharField(max_length=100, default='Admin')
    expense_date = models.DateField(auto_now_add=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.title} (KSH {self.amount})"


class Shift(models.Model):
    """Cashier register shift tracking."""

    shop = models.ForeignKey(Shop, on_delete=models.CASCADE, null=True, blank=True, related_name='shifts')
    cashier = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name='shifts')
    cashier_name = models.CharField(max_length=100, default='Cashier')
    opening_cash = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))
    closing_cash = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    started_at = models.DateTimeField(auto_now_add=True)
    ended_at = models.DateTimeField(null=True, blank=True)
    is_open = models.BooleanField(default=True)

    class Meta:
        ordering = ['-started_at']

    def __str__(self):
        state = 'Open' if self.is_open else 'Closed'
        return f"Shift #{self.id} - {self.cashier_name} ({state})"


class Customer(models.Model):
    """Registered retail customer supporting National ID verification & credit loans."""

    shop = models.ForeignKey(Shop, on_delete=models.CASCADE, null=True, blank=True, related_name='customers')
    name = models.CharField(max_length=150)
    national_id = models.CharField(max_length=32, blank=True, default='')
    phone = models.CharField(max_length=30, blank=True, default='')
    email = models.EmailField(blank=True, default='')
    address = models.CharField(max_length=200, blank=True, default='')
    id_image = models.ImageField(upload_to='customer_ids/', blank=True, null=True)
    id_consent_given = models.BooleanField(default=False)
    notes = models.TextField(blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.name} ({self.phone or self.masked_national_id or 'No ID'})"

    @property
    def masked_national_id(self):
        nid = (self.national_id or '').strip()
        if not nid:
            return ''
        if len(nid) <= 4:
            return '*' * len(nid)
        return '*' * (len(nid) - 4) + nid[-4:]


class Sale(models.Model):
    """Customer sale / order record (Cash & Safaricom M-Pesa only)."""

    PAYMENT_METHOD_CHOICES = [
        ('cash', 'Cash'),
        ('mpesa', 'M-Pesa'),
    ]

    STATUS_CHOICES = [
        ('paid', 'Paid'),
        ('pending', 'Pending'),
        ('failed', 'Failed'),
    ]

    shop = models.ForeignKey(Shop, on_delete=models.CASCADE, null=True, blank=True, related_name='sales')
    cashier = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name='sales')
    cashier_name = models.CharField(max_length=100, default='Cashier')
    shift = models.ForeignKey(Shift, on_delete=models.SET_NULL, null=True, blank=True, related_name='sales')
    customer = models.ForeignKey(Customer, on_delete=models.SET_NULL, null=True, blank=True, related_name='sales')
    customer_name = models.CharField(max_length=120, blank=True, default='Walk-in Customer')
    customer_phone = models.CharField(max_length=20, blank=True, default='')
    currency = models.CharField(max_length=10, default='KSH')
    subtotal = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))
    tax_amount = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))
    total_amount = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))
    total_cost = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))
    payment_method = models.CharField(max_length=20, choices=PAYMENT_METHOD_CHOICES, default='cash')
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='paid')
    receipt_id = models.CharField(max_length=120, blank=True, default='')
    notes = models.TextField(blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f"Sale #{self.id} - KSH {self.total_amount} [{self.status}]"

    @property
    def profit(self):
        return self.total_amount - self.total_cost


class SaleItem(models.Model):
    """Line item belonging to a Sale."""

    sale = models.ForeignKey(Sale, on_delete=models.CASCADE, related_name='items')
    product = models.ForeignKey(Product, on_delete=models.SET_NULL, null=True, related_name='sale_items')
    product_name = models.CharField(max_length=150)
    unit_price = models.DecimalField(max_digits=12, decimal_places=2)
    unit_cost = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))
    quantity = models.PositiveIntegerField(default=1)
    line_total = models.DecimalField(max_digits=12, decimal_places=2)

    def __str__(self):
        return f"{self.product_name} x{self.quantity}"


class MpesaPayment(models.Model):
    """Safaricom M-Pesa Daraja STK Push transaction log."""

    STATUS_CHOICES = [
        ('Pending', 'Pending'),
        ('Paid', 'Paid'),
        ('Failed', 'Failed'),
    ]

    shop = models.ForeignKey(Shop, on_delete=models.CASCADE, null=True, blank=True, related_name='mpesa_payments')
    sale = models.ForeignKey(Sale, on_delete=models.CASCADE, related_name='mpesa_payments', null=True, blank=True)
    customer_name = models.CharField(max_length=120, blank=True, default='Walk-in Customer')
    phone_number = models.CharField(max_length=20)
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    checkout_request_id = models.CharField(max_length=120, blank=True, default='')
    merchant_request_id = models.CharField(max_length=120, blank=True, default='')
    mpesa_receipt_number = models.CharField(max_length=100, blank=True, default='')
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='Pending')
    response_description = models.TextField(blank=True, default='')
    payment_date = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-payment_date']

    def __str__(self):
        return f"M-Pesa {self.phone_number} ({self.amount}) [{self.status}]"


class Loan(models.Model):
    """Customer credit / money or goods lent with repayment tracking."""

    LOAN_TYPE_CHOICES = [
        ('cash', 'Cash Loan'),
        ('goods', 'Goods on Credit'),
    ]

    STATUS_CHOICES = [
        ('pending', 'Pending'),
        ('partial', 'Partially Paid'),
        ('paid', 'Paid'),
    ]

    shop = models.ForeignKey(Shop, on_delete=models.CASCADE, null=True, blank=True, related_name='loans')
    customer = models.ForeignKey(Customer, on_delete=models.CASCADE, related_name='loans')
    sale = models.ForeignKey(Sale, on_delete=models.SET_NULL, null=True, blank=True, related_name='loans')
    loan_type = models.CharField(max_length=20, choices=LOAN_TYPE_CHOICES, default='cash')
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    amount_paid = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))
    date_lent = models.DateField(default=timezone.localdate)
    due_date = models.DateField(default=timezone.localdate)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='pending')
    notes = models.TextField(blank=True, default='')
    recorded_by = models.CharField(max_length=100, default='Admin')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-date_lent', '-created_at']

    def __str__(self):
        return f"Loan #{self.id} - {self.customer.name} (KES {self.amount})"

    @property
    def outstanding_amount(self):
        return max(Decimal('0.00'), Decimal(self.amount) - Decimal(self.amount_paid))

    def recalculate_status(self):
        total_paid = self.repayments.aggregate(total=models.Sum('amount_paid'))['total'] or Decimal('0.00')
        self.amount_paid = total_paid
        if total_paid >= self.amount:
            self.status = 'paid'
        elif total_paid > Decimal('0.00'):
            self.status = 'partial'
        else:
            self.status = 'pending'
        self.save(update_fields=['amount_paid', 'status', 'updated_at'])


class LoanRepayment(models.Model):
    """Full or partial repayment against a customer Loan."""

    PAYMENT_METHOD_CHOICES = [
        ('cash', 'Cash'),
        ('mpesa', 'M-Pesa'),
    ]

    loan = models.ForeignKey(Loan, on_delete=models.CASCADE, related_name='repayments')
    amount_paid = models.DecimalField(max_digits=12, decimal_places=2)
    payment_date = models.DateField(default=timezone.localdate)
    payment_method = models.CharField(max_length=20, choices=PAYMENT_METHOD_CHOICES, default='cash')
    notes = models.TextField(blank=True, default='')
    recorded_by = models.CharField(max_length=100, default='Admin')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-payment_date', '-created_at']

    def __str__(self):
        return f"Repayment KES {self.amount_paid} for Loan #{self.loan_id}"

    def save(self, *args, **kwargs):
        super().save(*args, **kwargs)
        self.loan.recalculate_status()
