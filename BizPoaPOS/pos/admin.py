from django.contrib import admin
from django.utils.html import format_html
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


admin.site.site_header = "BizPoa POS Administration"
admin.site.site_title = "BizPoa POS Portal"
admin.site.index_title = "Kenyan Retail Shops, Products, Customers, Loans & Safaricom M-Pesa"


@admin.register(Shop)
class ShopAdmin(admin.ModelAdmin):
    list_display = ('id', 'name', 'code', 'owner', 'mpesa_paybill', 'mpesa_till_number', 'low_stock_threshold', 'is_active')
    list_filter = ('is_active', 'mpesa_transaction_type')
    search_fields = ('name', 'code', 'location', 'phone', 'owner__username')
    filter_horizontal = ('staff',)


@admin.register(ShopSetting)
class ShopSettingAdmin(admin.ModelAdmin):
    list_display = ('shop_name', 'currency_code', 'tax_rate', 'low_stock_threshold', 'mpesa_paybill', 'updated_at')


@admin.register(Category)
class CategoryAdmin(admin.ModelAdmin):
    list_display = ('id', 'name', 'shop', 'slug')
    list_filter = ('shop',)
    search_fields = ('name',)


@admin.register(Product)
class ProductAdmin(admin.ModelAdmin):
    class Media:
        css = {'all': ('admin/css/custom_admin.css',)}

    list_display = ('id', 'name', 'shop', 'barcode', 'category', 'price', 'cost_price', 'stock', 'stock_badge', 'is_active')
    list_filter = ('shop', 'category', 'is_active')
    search_fields = ('name', 'barcode', 'tags', 'description')
    list_editable = ('price', 'stock', 'is_active')

    @admin.display(description='Stock Status')
    def stock_badge(self, obj):
        if obj.stock == 0:
            color, label = '#DC2626', 'Out of stock'
        elif obj.is_low_stock:
            color, label = '#D97706', f'{obj.stock} left'
        else:
            color, label = '#0D9488', f'{obj.stock} in stock'
        return format_html(
            '<span style="background:{};color:#fff;padding:3px 9px;border-radius:12px;font-size:11px;font-weight:600;">{}</span>',
            color,
            label,
        )


@admin.register(Supplier)
class SupplierAdmin(admin.ModelAdmin):
    list_display = ('id', 'name', 'shop', 'phone', 'location', 'created_at')
    list_filter = ('shop',)
    search_fields = ('name', 'phone', 'location')


class PurchaseItemInline(admin.TabularInline):
    model = PurchaseItem
    extra = 0
    readonly_fields = ('product_name', 'unit_of_measure', 'tax_rate', 'tax_amount', 'unit_cost', 'quantity', 'line_total')


@admin.register(Purchase)
class PurchaseAdmin(admin.ModelAdmin):
    list_display = ('id', 'purchase_order_no', 'shop', 'supplier_name', 'warehouse', 'invoice_date', 'reference_no', 'total_amount', 'payment_method', 'status', 'created_at')
    list_filter = ('shop', 'payment_method', 'status', 'warehouse', 'created_at')
    inlines = [PurchaseItemInline]


@admin.register(Expense)
class ExpenseAdmin(admin.ModelAdmin):
    list_display = ('id', 'title', 'shop', 'category', 'amount', 'payment_method', 'expense_date', 'recorded_by')
    list_filter = ('shop', 'category', 'payment_method', 'expense_date')
    search_fields = ('title', 'notes')


class SaleItemInline(admin.TabularInline):
    model = SaleItem
    extra = 0
    readonly_fields = ('product_name', 'unit_price', 'quantity', 'line_total')


@admin.register(Sale)
class SaleAdmin(admin.ModelAdmin):
    class Media:
        css = {'all': ('admin/css/custom_admin.css',)}

    list_display = ('id', 'shop', 'cashier_name', 'customer_name', 'currency', 'total_amount', 'payment_method', 'status_badge', 'receipt_id', 'created_at')
    list_filter = ('shop', 'payment_method', 'status', 'created_at')
    search_fields = ('id', 'cashier_name', 'customer_name', 'customer_phone', 'receipt_id')
    inlines = [SaleItemInline]
    actions = ['mark_paid', 'mark_failed']

    @admin.display(description='Status')
    def status_badge(self, obj):
        colors = {'paid': '#0D9488', 'pending': '#D97706', 'failed': '#DC2626'}
        bg = colors.get(obj.status, '#6c757d')
        return format_html(
            '<span style="background:{};color:#fff;padding:3px 10px;border-radius:12px;font-size:11px;font-weight:600;text-transform:uppercase;">{}</span>',
            bg,
            obj.status,
        )

    @admin.action(description='Mark selected sales as Paid')
    def mark_paid(self, request, queryset):
        queryset.update(status='paid')

    @admin.action(description='Mark selected sales as Failed')
    def mark_failed(self, request, queryset):
        queryset.update(status='failed')


@admin.register(Shift)
class ShiftAdmin(admin.ModelAdmin):
    list_display = ('id', 'shop', 'cashier_name', 'opening_cash', 'closing_cash', 'is_open', 'started_at', 'ended_at')
    list_filter = ('shop', 'is_open', 'started_at')


@admin.register(MpesaPayment)
class MpesaPaymentAdmin(admin.ModelAdmin):
    list_display = ('id', 'shop', 'sale', 'phone_number', 'amount', 'status', 'checkout_request_id', 'mpesa_receipt_number', 'payment_date')
    list_filter = ('shop', 'status', 'payment_date')
    search_fields = ('phone_number', 'checkout_request_id', 'mpesa_receipt_number', 'customer_name')


@admin.register(Customer)
class CustomerAdmin(admin.ModelAdmin):
    list_display = ('id', 'name', 'masked_id_display', 'phone', 'id_consent_given', 'shop', 'created_at')
    list_filter = ('shop', 'id_consent_given', 'created_at')
    search_fields = ('name', 'phone', 'national_id')

    @admin.display(description='National ID (Masked)')
    def masked_id_display(self, obj):
        return obj.masked_national_id or '-'


class LoanRepaymentInline(admin.TabularInline):
    model = LoanRepayment
    extra = 0
    readonly_fields = ('amount_paid', 'payment_date', 'payment_method', 'recorded_by')


@admin.register(Loan)
class LoanAdmin(admin.ModelAdmin):
    list_display = ('id', 'customer', 'loan_type', 'amount', 'amount_paid', 'date_lent', 'due_date', 'status_badge', 'shop')
    list_filter = ('shop', 'status', 'loan_type', 'date_lent')
    search_fields = ('customer__name', 'customer__phone', 'notes')
    inlines = [LoanRepaymentInline]

    @admin.display(description='Status')
    def status_badge(self, obj):
        colors = {'paid': '#0D9488', 'partial': '#2563EB', 'pending': '#D97706'}
        bg = colors.get(obj.status, '#64748B')
        return format_html(
            '<span style="background:{};color:#fff;padding:3px 10px;border-radius:12px;font-size:11px;font-weight:600;text-transform:uppercase;">{}</span>',
            bg,
            obj.status,
        )


@admin.register(LoanRepayment)
class LoanRepaymentAdmin(admin.ModelAdmin):
    list_display = ('id', 'loan', 'amount_paid', 'payment_date', 'payment_method', 'recorded_by')
    list_filter = ('payment_method', 'payment_date')
