from django.contrib.auth.models import Permission


SHOP_MODEL_PERMS = {
    'shop': ('view_shop', 'change_shop'),
    'category': ('view_category', 'add_category', 'change_category', 'delete_category'),
    'product': ('view_product', 'add_product', 'change_product', 'delete_product'),
    'supplier': ('view_supplier', 'add_supplier', 'change_supplier', 'delete_supplier'),
    'purchase': ('view_purchase', 'add_purchase', 'change_purchase', 'delete_purchase'),
    'purchaseitem': ('view_purchaseitem', 'add_purchaseitem', 'change_purchaseitem', 'delete_purchaseitem'),
    'expense': ('view_expense', 'add_expense', 'change_expense', 'delete_expense'),
    'shift': ('view_shift', 'add_shift', 'change_shift', 'delete_shift'),
    'sale': ('view_sale', 'add_sale', 'change_sale', 'delete_sale'),
    'saleitem': ('view_saleitem', 'add_saleitem', 'change_saleitem', 'delete_saleitem'),
    'mpesapayment': ('view_mpesapayment', 'add_mpesapayment', 'change_mpesapayment', 'delete_mpesapayment'),
    'customer': ('view_customer', 'add_customer', 'change_customer', 'delete_customer'),
    'loan': ('view_loan', 'add_loan', 'change_loan', 'delete_loan'),
    'loanrepayment': ('view_loanrepayment', 'add_loanrepayment', 'change_loanrepayment', 'delete_loanrepayment'),
}


def grant_shop_admin_access(user):
    """Give a shop owner/manager backend Django Admin access scoped to shop models only."""
    if not user or user.is_superuser:
        return

    if not user.is_staff:
        user.is_staff = True
        user.save(update_fields=['is_staff'])

    codenames = [code for codes in SHOP_MODEL_PERMS.values() for code in codes]
    perms = Permission.objects.filter(content_type__app_label='pos', codename__in=codenames)
    user.user_permissions.add(*perms)
