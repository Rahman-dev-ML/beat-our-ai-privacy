// Beat Our AI 1.1.2: wait for the new Codemagic build (above 15), attach it, note the fixes for App Review,
// and resubmit the rejected submission. Run: node release/asc-resubmit.cjs
const { api } = require('C:/Users/Lenovo/Desktop/aso-tools/pawsense-aso/asc-read.js');
const APP = '6832355509', VERSION = '67644752-5c6b-4738-a193-d102dee71c8c', OLD_BUILD = 15;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const t = () => new Date().toISOString().slice(11, 19);
const NOTES = 'Offline Tic Tac Toe. No account, no IAP, no ads. Open app -> pick board -> play.\n\n' +
  'Fixes for the 1 Dec 2026 review of 1.1.2 (build 15):\n' +
  '- 2.1(a) launch crash: build 15 was compiled with the iOS 27 SDK by mistake. This build uses the iOS 26 SDK, the same setup as our approved 1.0 build, and opens normally on iPhone and on iPad.\n' +
  '- 2.3.8 placeholder icon: replaced with the final Beat Our AI icon (orange AI "eye" O and green X). The splash screen placeholder was replaced too.';
(async () => {
  let B;
  for (let i = 0; i < 150; i++) {
    const b = (await api('GET', `/v1/builds?filter[app]=${APP}&sort=-uploadedDate&limit=1`)).data[0];
    if (b && +b.attributes.version > OLD_BUILD) {
      console.log(t(), 'build', b.attributes.version, b.attributes.processingState);
      if (b.attributes.processingState === 'VALID') { B = b; break; }
      if (/FAILED|INVALID/.test(b.attributes.processingState)) throw new Error('build ' + b.attributes.processingState);
    } else if (i % 5 === 0) console.log(t(), 'waiting for the new build to reach App Store Connect');
    await sleep(60000);
  }
  if (!B) throw new Error('timeout waiting for build');
  const bb = (await api('GET', `/v1/builds/${B.id}?include=buildBundles`)).included || [];
  const sdk = bb.find(x => x.type === 'buildBundles')?.attributes.sdkBuild || '';
  console.log(t(), 'SDK', sdk);
  if (sdk.startsWith('24')) throw new Error('build still uses the iOS 27 SDK (' + sdk + '); it would crash again. Not submitting.');
  if (B.attributes.usesNonExemptEncryption == null)
    await api('PATCH', `/v1/builds/${B.id}`, { data: { type: 'builds', id: B.id, attributes: { usesNonExemptEncryption: false } } }).catch(() => {});
  await api('PATCH', `/v1/appStoreVersions/${VERSION}/relationships/build`, { data: { type: 'builds', id: B.id } });
  console.log(t(), 'attached build', B.attributes.version);
  const rd = (await api('GET', `/v1/appStoreVersions/${VERSION}/appStoreReviewDetail`)).data;
  await api('PATCH', `/v1/appStoreReviewDetails/${rd.id}`, { data: { type: 'appStoreReviewDetails', id: rd.id, attributes: { notes: NOTES } } });
  console.log(t(), 'review notes updated');
  const sub = (await api('GET', `/v1/reviewSubmissions?filter[app]=${APP}&filter[state]=UNRESOLVED_ISSUES,READY_FOR_REVIEW&filter[platform]=IOS`)).data[0];
  if (!sub) throw new Error('no open submission found');
  await api('PATCH', `/v1/reviewSubmissions/${sub.id}`, { data: { type: 'reviewSubmissions', id: sub.id, attributes: { submitted: true } } });
  console.log(t(), 'RESUBMITTED', (await api('GET', `/v1/appStoreVersions/${VERSION}`)).data.attributes.appStoreState);
})().catch(e => { console.error('STOP', e.message, String(e.body || '').replace(/\s+/g, ' ').slice(0, 900)); process.exit(1); });
