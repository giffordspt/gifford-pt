const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const script = fs.readFileSync(require('node:path').join(__dirname, '../js/enquiry-attribution.js'), 'utf8');
const root = 'https://giffordspt.co.uk/';
const paid = '?utm_source=google&utm_medium=cpc&utm_campaign=cheltenham_search&gc_ad=pt';

function setup(path, entries) {
  const links = entries.map(([href, textContent = 'Message Jack']) => ({
    href, textContent,
    getAttribute(key) { return key === 'href' ? this.href : null; },
    setAttribute(key, value) { this[key] = value; },
    closest(selector) { return selector === 'a[href]' ? this : null; }
  }));
  const listeners = [];
  const window = {location: {href: root + path}};
  const document = {querySelectorAll() {return links;}, addEventListener(type, callback) {listeners.push(callback);}};
  const context = vm.createContext({window, document, URL, Set});
  vm.runInContext(script, context);
  return {links, window, listeners, context, click(link = links[0]) {
    listeners.forEach(cb => cb({target:link, button:0, defaultPrevented:false}));
  }};
}

test('organic WhatsApp links and normal navigation stay unchanged', () => {
  const input = 'https://wa.me/447507824925?text=Hi';
  const env = setup('personal-training-cheltenham', [[input], ['prices.html']]);
  assert.equal(env.links[0].href,input);
  assert.equal(env.links[1].href,'prices.html');
});
test('paid fitness enquiries carry a natural source sentence once', () => {
  const env=setup('personal-training-cheltenham'+paid, [['https://wa.me/447507824925?text=Hi%20Jack']]);
  env.click(); env.click();
  assert.equal(new URL(env.links[0].href).searchParams.get('text'), 'Hi Jack\n\nI found you through your fitness coaching advert on Google.');
});
test('boxing source survives browsing prices and changing service pages', () => {
  const first=setup('boxing-training-cheltenham'+paid.replace('gc_ad=pt','gc_ad=boxing'), [['prices.html#packages']]);
  assert.equal(new URL(first.links[0].href).hash,'#packages');
  const second=setup(first.links[0].href.slice(root.length), [['https://wa.me/447507824925']]);
  assert.match(new URL(second.links[0].href).searchParams.get('text'), /boxing advert on Google/);
});
test('source parameters alone do not mislabel organic visits', () => {
  for(const query of ['?gc_ad=pt','?gc_ad=bad&utm_source=google&utm_medium=cpc','?gc_ad=pt&utm_source=google&utm_medium=organic']) {
    const env=setup('prices'+query,[['https://wa.me/447507824925?text=Hi']]);
    assert.equal(env.links[0].href,'https://wa.me/447507824925?text=Hi');
  }
});
test('external links, unrelated WhatsApp recipients, hashes and private routes are untouched', () => {
  const urls=['https://example.com/','https://wa.me/441234567890?text=Hi','#book','/admin','/booking.html','/privacy.html','mailto:giffordspt@gmail.com'];
  const env=setup('personal-training-cheltenham'+paid,urls.map(x=>[x]));
  assert.deepEqual(env.links.map(x=>x.href),urls);
});
test('internal labels do not propagate click IDs or arbitrary user input', () => {
  const env=setup('personal-training-cheltenham'+paid+'&gclid=private-id&email=private%40example.com&utm_term=private-term',[['prices.html']]);
  const url=new URL(env.links[0].href);
  assert.equal(url.searchParams.get('gc_ad'),'pt');
  assert.equal(url.searchParams.has('gclid'),false);
  assert.equal(url.searchParams.has('email'),false);
  assert.equal(url.searchParams.has('utm_term'),false);
});
test('contact-click event is secondary intent data without personal details', () => {
  const env=setup('personal-training-cheltenham'+paid+'&gclid=private-id',[['https://wa.me/447507824925?text=My%20private%20taster%20message','Arrange a free taster']]);
  env.click();
  const event=env.window.dataLayer[0];
  assert.equal(event.event,'gc_contact_click');
  assert.equal(event.contact_method,'whatsapp');
  assert.equal(event.enquiry_intent,'intro');
  assert.equal(event.campaign_source,'google_ads');
  assert.equal(event.page_path,'/personal-training-cheltenham');
  assert.doesNotMatch(JSON.stringify(event),/private|447507824925|gclid|generate_lead|booking_complete/);
});
test('phone, email and external booking clicks are distinct from confirmed conversions', () => {
  const env=setup('',[['tel:+447507824925'],['mailto:giffordspt@gmail.com'],['https://gymcatch.com/app/provider/11813']]);
  env.links.forEach(link=>env.click(link));
  assert.deepEqual(Array.from(env.window.dataLayer,x=>x.contact_method),['phone','email','booking_outbound']);
});
test('dynamic WhatsApp message changes preserve the latest content', () => {
  const env=setup('index.html'+paid,[['https://wa.me/447507824925?text=Two%20people']]);
  env.links[0].href='https://wa.me/447507824925?text=Four%20people';
  env.click();
  assert.match(new URL(env.links[0].href).searchParams.get('text'), /^Four people\n\n/);
});
test('loading the script twice does not register duplicate click handlers', () => {
  const env=setup('personal-training-cheltenham'+paid,[['https://wa.me/447507824925']]);
  vm.runInContext(script,env.context);
  env.click();
  assert.equal(env.listeners.length,1);
  assert.equal(env.window.dataLayer.length,1);
});
