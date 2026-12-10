import re
from decimal import Decimal
from django.conf import settings
from django_daraja.mpesa.core import MpesaClient


def normalize_kenyan_phone(phone_number: str) -> str:
    """Normalize local phone numbers (07xx / 01xx / +254...) to 254XXXXXXXXX for Daraja."""
    digits = re.sub(r'\D', '', phone_number or '')
    if digits.startswith('0') and len(digits) == 10:
        return '254' + digits[1:]
    if digits.startswith('7') or digits.startswith('1'):
        if len(digits) == 9:
            return '254' + digits
    return digits


def trigger_mpesa_stk_push(
    phone_number: str,
    amount: Decimal,
    account_ref: str,
    description: str,
    shop_config=None,
):
    """Invoke django-daraja MpesaClient.stk_push and return normalized response data."""
    normalized_phone = normalize_kenyan_phone(phone_number)
    whole_amount = max(1, int(round(float(amount))))
    callback_url = getattr(settings, 'MPESA_CALLBACK_URL', 'https://darajambili.herokuapp.com/express-payment')

    cl = MpesaClient()
    response = cl.stk_push(
        normalized_phone,
        whole_amount,
        account_ref,
        description,
        callback_url,
    )
    return {
        'phone_number': normalized_phone,
        'amount': whole_amount,
        'transaction_type': getattr(shop_config, 'mpesa_transaction_type', 'CustomerPayBillOnline') if shop_config else 'CustomerPayBillOnline',
        'response_code': str(getattr(response, 'response_code', '') or ''),
        'checkout_request_id': getattr(response, 'checkout_request_id', '') or '',
        'merchant_request_id': getattr(response, 'merchant_request_id', '') or '',
        'customer_message': getattr(response, 'customer_message', '') or '',
        'response_description': getattr(response, 'response_description', '') or '',
    }
