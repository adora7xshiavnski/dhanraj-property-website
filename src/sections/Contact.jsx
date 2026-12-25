import { useState } from 'react';
import SectionHeading from '../components/SectionHeading.jsx';
import { useToast } from '../components/Toast.jsx';
import Reveal from '../components/Reveal.jsx';
import { trackEvent } from '../lib/pixel.js';
import { sendEnquiryEmail } from '../lib/email.js';
import { sendLead } from '../lib/adora.js';
import { SITE, fullAddress, mapsEmbedUrl, mapsLinkUrl, whatsappLink } from '../data/site.js';
import { MailIcon, PhoneIcon, PinIcon, WhatsAppIcon } from '../components/Icons.jsx';

const INTERESTS = ['Buy a Property', 'Sell a Property', 'Rent a Property', 'Invest in Property', 'Other'];

// Digits with the India country code, used for the call and WhatsApp buttons in the enquiry email.
const toIntlNumber = (phone) => {
  const digits = phone.replace(/\D/g, '');
  return digits.length === 10 ? `91${digits}` : digits;
};

const PROPERTY_TYPES = ['Flat / Apartment', 'House / Villa', 'Plot / Land', 'Shop / Showroom', 'Office Space', 'Other'];
const BUDGETS = ['Under 25 Lakh', '25 - 50 Lakh', '50 Lakh - 1 Crore', '1 - 2 Crore', 'Above 2 Crore'];
const BHK_OPTIONS = ['1 BHK', '2 BHK', '3 BHK', '4 BHK', '5+ BHK'];
const TIMELINES = ['Immediately', 'Within 1 month', 'Within 3 months', 'Within 6 months', 'Just exploring'];
const SOURCES = ['Google search', 'Facebook / Instagram', 'WhatsApp', 'Friend or family', 'Hoarding / Newspaper', 'Other'];
const CALL_TIMES = ['Morning (9 am - 12 pm)', 'Afternoon (12 pm - 4 pm)', 'Evening (4 pm - 8 pm)'];

const EMPTY = {
  name: '', phone: '', email: '', interest: INTERESTS[0], propertyType: '', bhk: '', budget: '', location: '', timeline: '', callTime: '', source: '',
  message: '', consent: false, hp_check: '',
};

export default function Contact() {
  const [form, setForm] = useState(EMPTY);
  const [invalid, setInvalid] = useState('');
  const [sending, setSending] = useState(false);
  const toast = useToast();

  const update = (e) => {
    const { name, value, type, checked } = e.target;
    setForm((f) => ({ ...f, [name]: type === 'checkbox' ? checked : value }));
    if (name === invalid) setInvalid('');
  };

  // Returns the first invalid field and its message, or null when the form is valid.
  const validate = () => {
    if (!form.name.trim()) return { field: 'name', message: 'Please enter your full name.' };
    if (!/^[0-9+\-\s]{10,15}$/.test(form.phone.trim()))
      return { field: 'phone', message: 'Please enter a valid 10-digit mobile number.' };
    if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim()))
      return { field: 'email', message: 'Please enter a valid email address, or leave it empty.' };
    if (!form.consent) return { field: 'consent', message: 'Please agree to the Privacy Policy to continue.' };
    return null;
  };

  // Shows the validation error and returns false when the form isn't ready to send.
  const checkForm = () => {
    const err = validate();
    if (err) {
      setInvalid(err.field);
      document.getElementById(err.field)?.focus();
      toast({ type: 'error', title: 'Please check your details', message: err.message });
      return false;
    }
    setInvalid('');
    return true;
  };

  const firstName = () => form.name.trim().split(' ')[0];

  // The extra optional details travel inside the message text, so the email template and the
  // webhook (whose fields are fixed) receive them without any change on their side.
  const extraDetails = () =>
    [
      form.propertyType && `Property type: ${form.propertyType}`,
      form.bhk && `Bedrooms: ${form.bhk}`,
      form.budget && `Budget: ${form.budget}`,
      form.location.trim() && `Preferred location: ${form.location.trim()}`,
      form.timeline && `Looking to move: ${form.timeline}`,
      form.callTime && `Best time to call: ${form.callTime}`,
      form.source && `Heard about us via: ${form.source}`,
    ].filter(Boolean);

  const fullMessage = () => [...extraDetails(), form.message.trim() && `Requirement: ${form.message.trim()}`].filter(Boolean).join('\n');

  const composeMessage = () =>
    [
      `Hello ${SITE.name},`,
      `Name: ${form.name.trim()}`,
      `Phone: ${form.phone.trim()}`,
      form.email.trim() && `Email: ${form.email.trim()}`,
      `Interested in: ${form.interest}`,
      ...extraDetails(),
      form.message.trim() && `Message: ${form.message.trim()}`,
    ]
      .filter(Boolean)
      .join('\n');

  // Emails the enquiry to the business through EmailJS.
  const sendEmail = async () => {
    if (sending || !checkForm()) return;
    // Bots fill the hidden honeypot field; pretend it worked without sending anything.
    if (form.hp_check) {
      setForm(EMPTY);
      return;
    }
    setSending(true);
    try {
      // The Adora7X webhook is the source of truth; its success decides what the visitor sees.
      const saved = await sendLead({
        name: form.name.trim(),
        email: form.email.trim() || undefined,
        phone: form.phone.trim(),
        message: fullMessage() || undefined,
        consent: form.consent,
      });
      if (!saved) throw new Error('Lead webhook did not return 200.');

      // Keep the existing notification email, but a failure here must not hide the saved lead.
      sendEnquiryEmail({
        name: form.name.trim(),
        phone: form.phone.trim(),
        email: form.email.trim() || 'Not provided',
        reply_to: form.email.trim(),
        interest: form.interest,
        message: fullMessage() || '(No message)',
        phone_intl: toIntlNumber(form.phone),
        to_email: SITE.email,
        submitted_at: new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }),
      }).catch((e) => console.error('Notification email failed:', e?.status));

      trackEvent('Lead', { content_name: 'Contact form', content_category: form.interest, method: 'email' });
      toast({
        type: 'success',
        title: `Thank you, ${firstName()}!`,
        message: 'Your enquiry has been sent. We will call you back shortly.',
      });
      setForm(EMPTY);
    } catch (e) {
      toast({
        type: 'error',
        title: 'Enquiry not sent',
        message: `Could not send your enquiry right now. Please try WhatsApp or call ${SITE.phoneDisplay}.`,
      });
    } finally {
      setSending(false);
    }
  };

  const sendWhatsApp = () => {
    if (!checkForm()) return;
    window.open(whatsappLink(composeMessage()), '_blank', 'noopener');
    trackEvent('Lead', { content_name: 'Contact form', content_category: form.interest, method: 'whatsapp' });
    toast({
      type: 'success',
      title: `Thank you, ${firstName()}!`,
      message: 'Your enquiry is ready in WhatsApp. Just press send and we will get back to you shortly.',
    });
    setForm(EMPTY);
  };

  return (
    <section className="section section--soft" id="contact">
      <div className="container">
        <SectionHeading
          eyebrow="Contact Us"
          title="Let's Find Your Dream Property"
          text="Send us your requirement and we will get back to you quickly. You can also call or visit our office."
        />

        <Reveal className="contact">
          <form
            className="contact__form"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              sendEmail();
            }}
          >
            <div className="field">
              <label htmlFor="name">Full Name</label>
              <input id="name" name="name" value={form.name} onChange={update} autoComplete="name" required aria-invalid={invalid === 'name'} />
            </div>
            <div className="field">
              <label htmlFor="phone">Phone Number</label>
              <input id="phone" name="phone" type="tel" value={form.phone} onChange={update} autoComplete="tel" required aria-invalid={invalid === 'phone'} />
            </div>
            <div className="field">
              <label htmlFor="email">Email Address (optional)</label>
              <input id="email" name="email" type="email" value={form.email} onChange={update} autoComplete="email" aria-invalid={invalid === 'email'} />
            </div>
            <div className="field">
              <label htmlFor="interest">I am looking to</label>
              <select id="interest" name="interest" value={form.interest} onChange={update}>
                {INTERESTS.map((i) => <option key={i}>{i}</option>)}
              </select>
            </div>
            <div className="field">
              <label htmlFor="propertyType">Property Type (optional)</label>
              <select id="propertyType" name="propertyType" value={form.propertyType} onChange={update}>
                <option value="">Select property type</option>
                {PROPERTY_TYPES.map((i) => <option key={i}>{i}</option>)}
              </select>
            </div>
            <div className="field">
              <label htmlFor="bhk">Bedrooms / BHK (optional)</label>
              <select id="bhk" name="bhk" value={form.bhk} onChange={update}>
                <option value="">Select BHK</option>
                {BHK_OPTIONS.map((i) => <option key={i}>{i}</option>)}
              </select>
            </div>
            <div className="field">
              <label htmlFor="budget">Budget (optional)</label>
              <select id="budget" name="budget" value={form.budget} onChange={update}>
                <option value="">Select budget range</option>
                {BUDGETS.map((i) => <option key={i}>{i}</option>)}
              </select>
            </div>
            <div className="field">
              <label htmlFor="location">Preferred Location (optional)</label>
              <input id="location" name="location" value={form.location} onChange={update} maxLength={100} placeholder="E.g. Vijay Nagar, Indore" />
            </div>
            <div className="field">
              <label htmlFor="timeline">When do you plan to move? (optional)</label>
              <select id="timeline" name="timeline" value={form.timeline} onChange={update}>
                <option value="">Select timeline</option>
                {TIMELINES.map((i) => <option key={i}>{i}</option>)}
              </select>
            </div>
            
            <div className="field">
              <label htmlFor="callTime">Best Time to Call (optional)</label>
              <select id="callTime" name="callTime" value={form.callTime} onChange={update}>
                <option value="">Any time</option>
                {CALL_TIMES.map((i) => <option key={i}>{i}</option>)}
              </select>
            </div>
            <div className="field">
              <label htmlFor="source">How did you hear about us? (optional)</label>
              <select id="source" name="source" value={form.source} onChange={update}>
                <option value="">Select one</option>
                {SOURCES.map((i) => <option key={i}>{i}</option>)}
              </select>
            </div>
            <div className="field">
              <label htmlFor="message">Your Requirement (optional)</label>
              <textarea
                id="message"
                name="message"
                rows="4"
                maxLength={2000}
                value={form.message}
                onChange={update}
                placeholder="E.g. 2 BHK flat near Rajendra Nagar, budget 40-50 lakh"
              />
            </div>

            {/* Honeypot: hidden from people, filled in by spam bots. Its name must not look like an
                autofill field (e.g. "company"), or browser autofill fills it and real enquiries are dropped. */}
            <div className="hp" aria-hidden="true">
              <label htmlFor="hp_check">Leave this empty</label>
              <input id="hp_check" name="hp_check" value={form.hp_check} onChange={update} tabIndex={-1} autoComplete="off" />
            </div>

            <label className={`consent ${invalid === 'consent' ? 'consent--invalid' : ''}`}>
              <input id="consent" type="checkbox" name="consent" checked={form.consent} onChange={update} />
              <span>
                I agree that {SITE.name} may contact me about my enquiry, as described in the{' '}
                <a href="/privacy-policy">Privacy Policy</a>.
              </span>
            </label>

            <div className="contact__buttons">
              <button type="submit" className="btn btn--gold" disabled={sending} aria-busy={sending}>
                {sending ? <span className="spinner" aria-hidden="true" /> : <MailIcon width={20} height={20} />}
                {sending ? 'Sending…' : 'Send Enquiry'}
              </button>
              <button type="button" className="btn btn--outline" onClick={sendWhatsApp} disabled={sending}>
                <WhatsAppIcon width={20} height={20} /> Send on WhatsApp
              </button>
            </div>
          </form>

          <div className="contact__info">
            <a className="info-card" href={SITE.phoneHref}>
              <span className="info-card__icon"><PhoneIcon /></span>
              <span><small>Call Us</small><strong>{SITE.phoneDisplay}</strong></span>
            </a>
            <a className="info-card" href={`mailto:${SITE.email}`}>
              <span className="info-card__icon"><MailIcon /></span>
              <span><small>Email Us</small><strong>{SITE.email}</strong></span>
            </a>
            <a className="info-card" href={mapsLinkUrl} target="_blank" rel="noopener noreferrer">
              <span className="info-card__icon"><PinIcon /></span>
              <span><small>Visit Our Office</small><strong>{fullAddress}</strong></span>
            </a>
            <div className="map">
              <iframe
                title={`${SITE.name} office location`}
                src={mapsEmbedUrl}
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
              />
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
