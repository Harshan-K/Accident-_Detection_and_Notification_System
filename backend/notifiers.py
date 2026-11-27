import time
import requests
import smtplib
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
from config import NOTIFICATION_COOLDOWN, get_setting

def normalize_phone(phone):
    if not phone:
        return ""
    p = str(phone).strip().replace(" ", "").replace("-", "").replace("(", "").replace(")", "")
    if not p.startswith("+") and not p.startswith("whatsapp:"):
        p = "+" + p
    return p

def normalize_whatsapp(phone):
    if not phone:
        return ""
    p = str(phone).strip().replace(" ", "").replace("-", "").replace("(", "").replace(")", "")
    if p.startswith("whatsapp:"):
        p = p[9:]
    if not p.startswith("+"):
        p = "+" + p
    return f"whatsapp:{p}"

class EmailNotifier:
    def get_config(self, host=None, port=None, user=None, password=None, from_email=None):
        return {
            'smtp_host': host or get_setting('smtp_host', ''),
            'smtp_port': int(port or get_setting('smtp_port', 587)),
            'smtp_user': user or get_setting('smtp_user', ''),
            'smtp_password': password or get_setting('smtp_password', ''),
            'from_email': from_email or get_setting('from_email', ''),
        }

    def is_configured(self, cfg=None):
        c = cfg or self.get_config()
        return bool(c['smtp_host'] and c['smtp_user'] and c['smtp_password'] and c['from_email'])

    def send_alert(self, to_email, subject, body, **override_cfg):
        cfg = self.get_config(**override_cfg)
        if not self.is_configured(cfg):
            err = "SMTP configuration incomplete (Host, User, App Password, and From Email required)."
            print(f"[WARNING] {err}")
            return False, err
        try:
            msg = MIMEMultipart()
            msg['From'] = cfg['from_email']
            msg['To'] = to_email
            msg['Subject'] = subject
            msg.attach(MIMEText(body, 'plain'))
            server = smtplib.SMTP(cfg['smtp_host'], cfg['smtp_port'], timeout=15)
            server.starttls()
            server.login(cfg['smtp_user'], cfg['smtp_password'])
            server.send_message(msg)
            server.quit()
            return True, "Email sent successfully"
        except Exception as e:
            err_msg = str(e)
            print(f"[ERROR] Failed to send email: {err_msg}")
            return False, err_msg

class SMSNotifier:
    def get_config(self, account_sid=None, auth_token=None, from_phone=None):
        return {
            'account_sid': account_sid or get_setting('twilio_account_sid', ''),
            'auth_token': auth_token or get_setting('twilio_auth_token', ''),
            'from_phone': normalize_phone(from_phone or get_setting('twilio_from_phone', '')),
        }

    def is_configured(self, cfg=None):
        c = cfg or self.get_config()
        return bool(c['account_sid'] and c['auth_token'] and c['from_phone'])

    def send_alert(self, to_phone, message, **override_cfg):
        cfg = self.get_config(**override_cfg)
        if not self.is_configured(cfg):
            err = "Twilio SMS configuration incomplete (Account SID, Auth Token, and Sender Phone required)."
            print(f"[WARNING] {err}")
            return False, err

        dest_phone = normalize_phone(to_phone)
        if not dest_phone:
            return False, "Destination phone number is required."

        try:
            from twilio.rest import Client
            client = Client(cfg['account_sid'], cfg['auth_token'])
            msg = client.messages.create(body=message, from_=cfg['from_phone'], to=dest_phone)
            return True, f"SMS sent (SID: {msg.sid})"
        except Exception as e:
            err_msg = str(e)
            print(f"[ERROR] Failed to send SMS: {err_msg}")
            return False, err_msg

class WhatsAppNotifier:
    def get_config(self, account_sid=None, auth_token=None, from_whatsapp=None):
        return {
            'account_sid': account_sid or get_setting('twilio_account_sid', ''),
            'auth_token': auth_token or get_setting('twilio_auth_token', ''),
            'from_whatsapp': normalize_whatsapp(from_whatsapp or get_setting('twilio_from_whatsapp', '')),
        }

    def is_configured(self, cfg=None):
        c = cfg or self.get_config()
        return bool(c['account_sid'] and c['auth_token'] and c['from_whatsapp'])

    def send_alert(self, to_whatsapp, message, **override_cfg):
        cfg = self.get_config(**override_cfg)
        if not self.is_configured(cfg):
            err = "Twilio WhatsApp configuration incomplete (Account SID, Auth Token, and Sender WhatsApp required)."
            print(f"[WARNING] {err}")
            return False, err

        dest_whatsapp = normalize_whatsapp(to_whatsapp)
        if not dest_whatsapp:
            return False, "Destination WhatsApp number is required."

        if dest_whatsapp == cfg['from_whatsapp']:
            return False, "Destination WhatsApp number cannot be identical to the Sender number. Please enter your personal/recipient phone number."

        try:
            from twilio.rest import Client
            client = Client(cfg['account_sid'], cfg['auth_token'])
            msg = client.messages.create(body=message, from_=cfg['from_whatsapp'], to=dest_whatsapp)
            return True, f"WhatsApp message sent (SID: {msg.sid})"
        except Exception as e:
            err_msg = str(e)
            print(f"[ERROR] Failed to send WhatsApp: {err_msg}")
            return False, err_msg

email_notifier = EmailNotifier()
sms_notifier = SMSNotifier()
whatsapp_notifier = WhatsAppNotifier()
