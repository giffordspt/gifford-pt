/* Source labels and contact-click events. No cookies, storage or network calls.
 * gc_contact_click is a diagnostic event, never proof of an enquiry or booking.
 * A consent-gated Google tag must be configured separately before it is measured.
 */
(function () {
  'use strict';
  if (window.gcEnquiryAttributionLoaded) return;
  window.gcEnquiryAttributionLoaded = true;

  var page = new URL(window.location.href);
  var source = page.searchParams.get('gc_ad');
  var paidVisit = page.searchParams.get('utm_source') === 'google' &&
    page.searchParams.get('utm_medium') === 'cpc' &&
    (source === 'pt' || source === 'boxing');
  var sourceText = paidVisit
    ? 'I found you through your ' + (source === 'boxing' ? 'boxing' : 'fitness coaching') + ' advert on Google.'
    : '';
  var service = page.pathname.indexOf('boxing-training-cheltenham') !== -1 ? 'boxing' :
    page.pathname.indexOf('personal-training-cheltenham') !== -1 ? 'pt' : 'general';
  var internalPages = new Set(['/', '/index', '/index.html', '/prices', '/prices.html',
    '/personal-training-cheltenham', '/personal-training-cheltenham.html',
    '/boxing-training-cheltenham', '/boxing-training-cheltenham.html',
    '/group-fitness-classes-cheltenham', '/group-fitness-classes-cheltenham.html']);

  function linkUrl(link) {
    try { return new URL(link.getAttribute('href'), page.href); } catch (_) { return null; }
  }

  function isWhatsApp(url) {
    return url.protocol === 'https:' && url.hostname === 'wa.me' &&
      /^\/447507824925\/?$/.test(url.pathname);
  }

  function prepareLink(link) {
    var url = linkUrl(link);
    if (!url || !paidVisit) return;
    if (isWhatsApp(url)) {
      var message = url.searchParams.get('text') || "Hi Jack, I'd like to ask about coaching.";
      if (message.indexOf(sourceText) === -1) {
        url.searchParams.set('text', message.trim() + '\n\n' + sourceText);
        link.setAttribute('href', url.href);
      }
    } else if (url.origin === page.origin && internalPages.has(url.pathname) &&
               !link.getAttribute('href').startsWith('#')) {
      // Carry only fixed, non-identifying campaign labels between public pages.
      // Never copy click IDs, keywords, free text or arbitrary query parameters.
      url.searchParams.set('utm_source', 'google');
      url.searchParams.set('utm_medium', 'cpc');
      url.searchParams.set('utm_campaign', 'cheltenham_search');
      url.searchParams.set('utm_content', source);
      url.searchParams.set('gc_ad', source);
      link.setAttribute('href', url.href);
    }
  }

  document.querySelectorAll('a[href]').forEach(prepareLink);
  document.addEventListener('click', function (event) {
    if (event.defaultPrevented || event.button > 0) return;
    var link = event.target.closest && event.target.closest('a[href]');
    if (!link) return;
    // Group-size controls can change WhatsApp URLs after the initial page load.
    prepareLink(link);
    var url = linkUrl(link);
    if (!url) return;
    var method = isWhatsApp(url) ? 'whatsapp' :
      url.protocol === 'tel:' ? 'phone' : url.protocol === 'mailto:' ? 'email' :
      url.protocol === 'https:' && url.hostname === 'gymcatch.com' ? 'booking_outbound' : '';
    if (!method) return;
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({
      event: 'gc_contact_click',
      contact_method: method,
      service: service,
      enquiry_intent: /taster|introductory/i.test(link.textContent + ' ' + (url.searchParams.get('text') || '')) ? 'intro' : 'general',
      campaign_source: paidVisit ? 'google_ads' : 'other_or_unknown',
      campaign_service: paidVisit ? source : 'unknown',
      page_path: page.pathname
    });
  });
})();
