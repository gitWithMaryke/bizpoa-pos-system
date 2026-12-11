from django.urls import include, path
from rest_framework import routers
from . import views

router = routers.DefaultRouter()
router.register(r'shops', views.ShopViewSet, basename='shop')
router.register(r'categories', views.CategoryViewSet, basename='category')
router.register(r'products', views.ProductViewSet, basename='product')
router.register(r'suppliers', views.SupplierViewSet, basename='supplier')
router.register(r'purchases', views.PurchaseViewSet, basename='purchase')
router.register(r'expenses', views.ExpenseViewSet, basename='expense')
router.register(r'shifts', views.ShiftViewSet, basename='shift')
router.register(r'sales', views.SaleViewSet, basename='sale')
router.register(r'customers', views.CustomerViewSet, basename='customer')
router.register(r'loans', views.LoanViewSet, basename='loan')
router.register(r'repayments', views.LoanRepaymentViewSet, basename='repayment')

urlpatterns = [
    path('', include(router.urls)),
    path('settings/', views.shop_settings_view, name='shop-settings'),
    path('dashboard/summary/', views.dashboard_summary, name='dashboard-summary'),
    path('mpesa/stk-push/', views.mpesa_stk_push_view, name='mpesa-stk-push'),
    path('mpesa/callback/', views.mpesa_callback_view, name='mpesa-callback'),
    path('mpesa/payments/', views.mpesa_payments_list, name='mpesa-payments'),
    path('auth/login/', views.auth_login_view, name='auth-login'),
    path('auth/logout/', views.auth_logout_view, name='auth-logout'),
    path('auth/me/', views.auth_me_view, name='auth-me'),
]
