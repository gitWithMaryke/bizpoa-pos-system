from django.contrib import admin
from django.db.models import Q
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
from .permissions import grant_shop_admin_access


admin.site.site_header = "BizPoa POS Administration"
admin.site.site_title = "BizPoa POS Portal"
admin.site.index_title = "Shop Inventory, Sales, Customers, Loans & Safaricom M-Pesa"


def _admin_user_shops(user):
    if user.is_superuser:
        return Shop.objects.all()
    return Shop.objects.filter(Q(owner=user) | Q(staff=user)).distinct()


class ShopScopedAdminMixin:
    """Restrict Django Admin records & FK dropdowns to the signed-in user's shop(s)."""

    shop_lookup = 'shop'

    def get_queryset(self, request):
        qs = super().get_queryset(request)
        if request.user.is_superuser:
            return qs
        shops = _admin_user_shops(request.user)
        return qs.filter(**{f'{self.shop_lookup}__in': shops})

    def _belongs_to_user(self, request, obj):
        if obj is None or request.user.is_superuser:
            return True
        shop_id = getattr(obj, 'shop_id', None)
        if shop_id is None and self.shop_lookup != 'shop':
            parent = getattr(obj, self.shop_lookup.split('__')[0], None)
            shop_id = getattr(parent, 'shop_id', None)
        return _admin_user_shops(request.user).filter(id=shop_id).exists()

    def has_view_permission(self, request, obj=None):
        return super().has_view_permission(request, obj) and self._belongs_to_user(request, obj)

    def has_change_permission(self, request, obj=None):
        return super().has_change_permission(request, obj) and self._belongs_to_user(request, obj)

    def has_delete_permission(self, request, obj=None):
        return super().has_delete_permission(request, obj) and self._belongs_to_user(request, obj)

    def formfield_for_foreignkey(self, db_field, request, **kwargs):
        if not request.user.is_superuser:
            shops = _admin_user_shops(request.user)
            if db_field.name == 'shop':
                kwargs['queryset'] = shops
            elif db_field.name in ('category', 'supplier', 'product', 'customer', 'shift', 'sale'):
                kwargs['queryset'] = db_field.related_model.objects.filter(shop__in=shops)
            elif db_field.name == 'loan':
                kwargs['queryset'] = Loan.objects.filter(shop__in=shops)
        return super().formfield_for_foreignkey(db_field, request, **kwargs)

    def save_model(self, request, obj, form, change):
        if not request.user.is_superuser and hasattr(obj, 'shop'):
            shops = _admin_user_shops(request.user)
            if not obj.shop_id or not shops.filter(id=obj.shop_id).exists():
                obj.shop = shops.first()
        super().save_model(request, obj, form, change)


@admin.register(Shop)
class ShopAdmin(admin.ModelAdmin):
    list_display = ('id', 'name', 'code', 'owner', 'mpesa_paybill', 'mpesa_till_number', 'low_stock_threshold', 'is_active')
    list_filter = ('is_active', 'mpesa_transaction_type')
    search_fields = ('name', 'code', 'location', 'phone', 'owner__username')
    filter_horizontal = ('staff',)

    def get_queryset(self, request):
        return _admin_user_shops(request.user)

    def has_add_permission(self, request):
        return request.user.is_superuser

    def has_delete_permission(self, request, obj=None):
        return request.user.is_superuser

    def has_view_permission(self, request, obj=None):
        if not super().has_view_permission(request, obj):
            return False
        return obj is None or request.user.is_superuser or _admin_user_shops(request.user).filter(id=obj.id).exists()

    def has_change_permission(self, request, obj=None):
        if not super().has_change_permission(request, obj):
            return False
        return obj is None or request.user.is_superuser or _admin_user_shops(request.user).filter(id=obj.id).exists()

    def get_readonly_fields(self, request, obj=None):
        if request.user.is_superuser:
            return ()
        return ('code', 'owner', 'staff', 'is_active')

    def save_model(self, request, obj, form, change):
        super().save_model(request, obj, form, change)
        if obj.owner:
            grant_shop_admin_access(obj.owner)

    def save_related(self, request, form, formsets, change):
        super().save_related(request, form, formsets, change)
        shop = form.instance
        if shop.owner:
            grant_shop_admin_access(shop.owner)
        for member in shop.staff.all():
            grant_shop_admin_access(member)


@admin.register(ShopSetting)
class ShopSettingAdmin(admin.ModelAdmin):
    list_display = ('shop_name', 'currency_code', 'tax_rate', 'low_stock_threshold', 'mpesa_paybill', 'updated_at')

    def has_module_permission(self, request):
        return request.user.is_superuser

    def has_view_permission(self, request, obj=None):
        return request.user.is_superuser

    def has_change_permission(self, request, obj=None):
        return request.user.is_superuser

    def has_add_permission(self, request):
        return request.user.is_superuser

    def has_delete_permission(self, request, obj=None):
        return request.user.is_superuser


@admin.register(Category)
class CategoryAdmin(ShopScopedAdminMixin, admin.ModelAdmin):
    list_display = ('id', 'name', 'shop', 'slug')
    list_filter = ('shop',)
    search_fields = ('name',)


@admin.register(Product)
class ProductAdmin(ShopScopedAdminMixin, admin.ModelAdmin):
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
class SupplierAdmin(ShopScopedAdminMixin, admin.ModelAdmin):
    list_display = ('id', 'name', 'shop', 'phone', 'location', 'created_at')
    list_filter = ('shop',)
    search_fields = ('name', 'phone', 'location')


class PurchaseItemInline(admin.TabularInline):
    model = PurchaseItem
    extra = 0
    readonly_fields = ('product_name', 'unit_of_measure', 'tax_rate', 'tax_amount', 'unit_cost', 'quantity', 'line_total')


@admin.register(Purchase)
class PurchaseAdmin(ShopScopedAdminMixin, admin.ModelAdmin):
    list_display = ('id', 'purchase_order_no', 'shop', 'supplier_name', 'warehouse', 'invoice_date', 'reference_no', 'total_amount', 'payment_method', 'status', 'created_at')
    list_filter = ('shop', 'payment_method', 'status', 'warehouse', 'created_at')
    inlines = [PurchaseItemInline]


@admin.register(Expense)
class ExpenseAdmin(ShopScopedAdminMixin, admin.ModelAdmin):
    list_display = ('id', 'title', 'shop', 'category', 'amount', 'payment_method', 'expense_date', 'recorded_by')
    list_filter = ('shop', 'category', 'payment_method', 'expense_date')
    search_fields = ('title', 'notes')


class SaleItemInline(admin.TabularInline):
    model = SaleItem
    extra = 0
    readonly_fields = ('product_name', 'unit_price', 'quantity', 'line_total')


@admin.register(Sale)
class SaleAdmin(ShopScopedAdminMixin, admin.ModelAdmin):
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
class ShiftAdmin(ShopScopedAdminMixin, admin.ModelAdmin):
    list_display = ('id', 'shop', 'cashier_name', 'opening_cash', 'closing_cash', 'is_open', 'started_at', 'ended_at')
    list_filter = ('shop', 'is_open', 'started_at')


@admin.register(MpesaPayment)
class MpesaPaymentAdmin(ShopScopedAdminMixin, admin.ModelAdmin):
    list_display = ('id', 'shop', 'sale', 'phone_number', 'amount', 'status', 'checkout_request_id', 'mpesa_receipt_number', 'payment_date')
    list_filter = ('shop', 'status', 'payment_date')
    search_fields = ('phone_number', 'checkout_request_id', 'mpesa_receipt_number', 'customer_name')


@admin.register(Customer)
class CustomerAdmin(ShopScopedAdminMixin, admin.ModelAdmin):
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
class LoanAdmin(ShopScopedAdminMixin, admin.ModelAdmin):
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
