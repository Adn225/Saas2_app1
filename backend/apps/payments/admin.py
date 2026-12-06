from django.contrib import admin

from .models import Commission, Invoice, Payment, Payout, Refund, WebhookEvent

admin.site.register([Payment, Commission, Invoice, Refund, Payout, WebhookEvent])
