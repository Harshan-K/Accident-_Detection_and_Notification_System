import React, { useState, useEffect } from 'react';
import api from '../api/client';
import { useAuth } from '../contexts/AuthContext';

export default function Settings() {
  const { isOperator } = useAuth();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testingChannel, setTestingChannel] = useState(null);
  const [testResult, setTestResult] = useState(null);

  const [formData, setFormData] = useState({
    confidence_threshold: '0.5',
    process_every_n_frames: '2',
    notification_cooldown: '60',
    detection_speed: 'normal',
    smtp_host: '',
    smtp_port: '587',
    smtp_user: '',
    smtp_password: '',
    from_email: '',
    twilio_account_sid: '',
    twilio_auth_token: '',
    twilio_from_phone: '',
    twilio_from_whatsapp: '',
    alert_recipient_phone: '',
  });

  useEffect(() => {
    const fetchSettings = async () => {
      try {
        const res = await api('/api/settings');
        if (res.ok) {
          const data = await res.json();
          setFormData(prev => ({ ...prev, ...data }));
        }
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    };
    fetchSettings();
  }, []);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setTestResult(null);
    try {
      const res = await api('/api/settings', {
        method: 'PUT',
        body: JSON.stringify(formData),
      });
      if (res.ok) {
        alert('Settings saved successfully!');
      } else {
        alert('Failed to save settings');
      }
    } catch (e) {
      alert(`Error: ${e.message}`);
    } finally {
      setSaving(false);
    }
  };

  const handleTestNotification = async (channel) => {
    setTestingChannel(channel);
    setTestResult(null);

    if (channel === 'whatsapp' && !formData.alert_recipient_phone) {
      setTestResult({
        channel,
        success: false,
        details: 'Please enter your personal "Recipient Phone / WhatsApp" number (e.g. +919876543210) to receive the WhatsApp test alert.',
      });
      setTestingChannel(null);
      return;
    }

    if (channel === 'sms' && !formData.alert_recipient_phone && !formData.twilio_from_phone) {
      setTestResult({
        channel,
        success: false,
        details: 'Please enter a "Recipient Phone / WhatsApp" number to receive the SMS test alert.',
      });
      setTestingChannel(null);
      return;
    }

    const payload = {
      ...formData,
      email: channel === 'email' ? (formData.from_email || 'test@example.com') : false,
      sms: channel === 'sms' ? (formData.alert_recipient_phone || formData.twilio_from_phone) : false,
      whatsapp: channel === 'whatsapp' ? (formData.alert_recipient_phone || formData.twilio_from_whatsapp) : false,
      recipient_phone: formData.alert_recipient_phone,
      recipient_whatsapp: formData.alert_recipient_phone,
    };

    try {
      const res = await api('/api/notifications/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      const isSuccess = data.results?.[channel] === 'sent';
      const detailMsg = data.details?.[channel] || data.results?.[channel] || (isSuccess ? 'Sent successfully' : 'Failed');
      setTestResult({
        channel,
        success: isSuccess,
        details: detailMsg,
      });
    } catch (e) {
      setTestResult({ channel, success: false, details: e.message });
    } finally {
      setTestingChannel(null);
    }
  };

  if (loading) {
    return (
      <div className="card p-12 text-center text-gray-400 rounded-2xl bg-white dark:bg-gray-800">
        <i className="fas fa-spinner animate-spin text-2xl mb-2 block text-primary"></i>
        Loading system configuration...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <form onSubmit={handleSave} className="space-y-6">
        {/* Detection Engine Parameters */}
        <div className="card p-6 rounded-2xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700">
          <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-4 flex items-center gap-2">
            <i className="fas fa-brain text-primary"></i> Detection Engine Parameters
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">
                Confidence Threshold (0.1 - 1.0)
              </label>
              <input
                type="number"
                step="0.05"
                min="0.1"
                max="1.0"
                name="confidence_threshold"
                value={formData.confidence_threshold}
                onChange={handleChange}
                className="w-full px-3.5 py-2 rounded-xl text-xs border border-gray-300 dark:border-gray-600 dark:bg-gray-700 dark:text-white outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">
                Process Every N Frames
              </label>
              <input
                type="number"
                min="1"
                max="10"
                name="process_every_n_frames"
                value={formData.process_every_n_frames}
                onChange={handleChange}
                className="w-full px-3.5 py-2 rounded-xl text-xs border border-gray-300 dark:border-gray-600 dark:bg-gray-700 dark:text-white outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">
                Alert Cooldown (Seconds)
              </label>
              <input
                type="number"
                min="5"
                max="600"
                name="notification_cooldown"
                value={formData.notification_cooldown}
                onChange={handleChange}
                className="w-full px-3.5 py-2 rounded-xl text-xs border border-gray-300 dark:border-gray-600 dark:bg-gray-700 dark:text-white outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">
                Processing Speed Profile
              </label>
              <select
                name="detection_speed"
                value={formData.detection_speed}
                onChange={handleChange}
                className="w-full px-3.5 py-2 rounded-xl text-xs border border-gray-300 dark:border-gray-600 dark:bg-gray-700 dark:text-white outline-none"
              >
                <option value="fast">Fast (Real-time)</option>
                <option value="normal">Normal (Balanced)</option>
                <option value="accurate">High Accuracy</option>
              </select>
            </div>
          </div>
        </div>

        {/* Email SMTP Alert Channel */}
        <div className="card p-6 rounded-2xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2">
              <i className="fas fa-envelope text-orange-500"></i> Email (SMTP) Dispatch Alerts
            </h3>
            <button
              type="button"
              onClick={() => handleTestNotification('email')}
              disabled={testingChannel === 'email'}
              className="px-3 py-1.5 bg-orange-50 dark:bg-orange-900/30 text-orange-600 dark:text-orange-400 rounded-lg text-xs font-semibold hover:bg-orange-100 transition"
            >
              {testingChannel === 'email' ? 'Sending Test...' : 'Test Email Alert'}
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">
                SMTP Host
              </label>
              <input
                type="text"
                name="smtp_host"
                value={formData.smtp_host}
                onChange={handleChange}
                placeholder="smtp.gmail.com"
                className="w-full px-3.5 py-2 rounded-xl text-xs border border-gray-300 dark:border-gray-600 dark:bg-gray-700 dark:text-white outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">
                SMTP Port
              </label>
              <input
                type="number"
                name="smtp_port"
                value={formData.smtp_port}
                onChange={handleChange}
                placeholder="587"
                className="w-full px-3.5 py-2 rounded-xl text-xs border border-gray-300 dark:border-gray-600 dark:bg-gray-700 dark:text-white outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">
                From Email
              </label>
              <input
                type="email"
                name="from_email"
                value={formData.from_email}
                onChange={handleChange}
                placeholder="alerts@domain.com"
                className="w-full px-3.5 py-2 rounded-xl text-xs border border-gray-300 dark:border-gray-600 dark:bg-gray-700 dark:text-white outline-none"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">
                SMTP Username
              </label>
              <input
                type="text"
                name="smtp_user"
                value={formData.smtp_user}
                onChange={handleChange}
                className="w-full px-3.5 py-2 rounded-xl text-xs border border-gray-300 dark:border-gray-600 dark:bg-gray-700 dark:text-white outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">
                SMTP App Password
              </label>
              <input
                type="password"
                name="smtp_password"
                value={formData.smtp_password}
                onChange={handleChange}
                className="w-full px-3.5 py-2 rounded-xl text-xs border border-gray-300 dark:border-gray-600 dark:bg-gray-700 dark:text-white outline-none"
              />
            </div>
          </div>
        </div>

        {/* Twilio SMS & WhatsApp */}
        <div className="card p-6 rounded-2xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2">
                <i className="fab fa-whatsapp text-green-500"></i> Twilio SMS & WhatsApp Dispatch
              </h3>
              <p className="text-[11px] text-gray-400 mt-0.5">
                Send instant emergency SMS and WhatsApp notifications when accidents are identified
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => handleTestNotification('sms')}
                disabled={testingChannel === 'sms'}
                className="px-3 py-1.5 bg-gray-100 dark:bg-gray-700 text-xs font-semibold rounded-lg hover:bg-gray-200 dark:hover:bg-gray-600 transition"
              >
                {testingChannel === 'sms' ? 'Sending...' : 'Test SMS'}
              </button>
              <button
                type="button"
                onClick={() => handleTestNotification('whatsapp')}
                disabled={testingChannel === 'whatsapp'}
                className="px-3 py-1.5 bg-green-50 dark:bg-green-900/30 text-green-600 dark:text-green-400 text-xs font-semibold rounded-lg hover:bg-green-100 transition"
              >
                {testingChannel === 'whatsapp' ? 'Sending...' : 'Test WhatsApp'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">
                Account SID
              </label>
              <input
                type="text"
                name="twilio_account_sid"
                value={formData.twilio_account_sid}
                onChange={handleChange}
                placeholder="ACxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
                className="w-full px-3.5 py-2 rounded-xl text-xs border border-gray-300 dark:border-gray-600 dark:bg-gray-700 dark:text-white outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">
                Auth Token
              </label>
              <input
                type="password"
                name="twilio_auth_token"
                value={formData.twilio_auth_token}
                onChange={handleChange}
                placeholder="••••••••••••••••••••••••••••••••"
                className="w-full px-3.5 py-2 rounded-xl text-xs border border-gray-300 dark:border-gray-600 dark:bg-gray-700 dark:text-white outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">
                Alert Recipient Phone / WhatsApp <span className="text-rose-500 font-bold">*</span>
              </label>
              <input
                type="text"
                name="alert_recipient_phone"
                value={formData.alert_recipient_phone}
                onChange={handleChange}
                placeholder="+919876543210 (Your Phone Number)"
                className="w-full px-3.5 py-2 rounded-xl text-xs border border-indigo-400 dark:border-indigo-500 dark:bg-gray-700 dark:text-white outline-none ring-1 ring-indigo-400/30"
              />
              <span className="text-[10px] text-gray-400 mt-1 block">
                Destination phone number for test & accident emergency alerts
              </span>
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">
                Sender Phone (SMS)
              </label>
              <input
                type="text"
                name="twilio_from_phone"
                value={formData.twilio_from_phone}
                onChange={handleChange}
                placeholder="+18777804236 (Twilio Phone Number)"
                className="w-full px-3.5 py-2 rounded-xl text-xs border border-gray-300 dark:border-gray-600 dark:bg-gray-700 dark:text-white outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">
                Sender WhatsApp Number
              </label>
              <input
                type="text"
                name="twilio_from_whatsapp"
                value={formData.twilio_from_whatsapp}
                onChange={handleChange}
                placeholder="+14155238886 (Twilio Sandbox Number)"
                className="w-full px-3.5 py-2 rounded-xl text-xs border border-gray-300 dark:border-gray-600 dark:bg-gray-700 dark:text-white outline-none"
              />
            </div>
          </div>
        </div>

        {/* Test Result Toast */}
        {testResult && (
          <div
            className={`p-4 rounded-xl text-xs font-medium flex items-center justify-between shadow-md ${
              testResult.success
                ? 'bg-green-50 text-green-700 dark:bg-green-900/30 dark:text-green-300 border border-green-200 dark:border-green-800'
                : 'bg-red-50 text-rose-700 dark:bg-red-900/30 dark:text-rose-300 border border-red-200 dark:border-red-800'
            }`}
          >
            <div className="flex items-center gap-2">
              <i className={`fas ${testResult.success ? 'fa-circle-check text-green-500' : 'fa-circle-exclamation text-rose-500'} text-base`}></i>
              <div>
                <span className="font-bold capitalize">{testResult.channel} Alert Test: </span>
                <span>{testResult.details}</span>
              </div>
            </div>
            <button type="button" onClick={() => setTestResult(null)} className="p-1 hover:opacity-75">
              <i className="fas fa-times"></i>
            </button>
          </div>
        )}

        {/* Submit Button */}
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="px-6 py-3 bg-primary hover:bg-primary-600 text-white font-bold rounded-xl text-sm transition shadow-lg shadow-primary/25 disabled:opacity-50 flex items-center gap-2"
          >
            {saving ? (
              <>
                <i className="fas fa-spinner animate-spin"></i> Saving Settings...
              </>
            ) : (
              <>
                <i className="fas fa-save"></i> Save All Settings
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
