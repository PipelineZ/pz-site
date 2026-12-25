/*
 * The hero picture, one short story that plays once and rests on its last frame: a request is typed,
 * the AI (the spark) builds the pipeline, a check holds the load back, the AI proposes a fix, it is
 * approved, and the orders land in the table. All of it is a function of time.
 */
const root = document.querySelector('[data-opening]'), cv = root.querySelector('canvas'), g = cv.getContext('2d');
const typed = root.querySelector('[data-typed]'), send = root.querySelector('[data-send]'), head = root.querySelector('[data-top]'), replay = root.querySelector('[data-replay]');
const TEXT = root.querySelector('[data-ask]').textContent.trim(), narrow = matchMedia('(max-width: 64rem)');
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const LIGHT = { bg: '#fafaf7', ink: '#1a1a17', onInk: '#ffffff', soft: '#c4c0b4', mut: '#6b675d', off: '#8b8779', line: '#dad7cc', plan: '#cdc8b8', panel: '#ffffff', y: '#fac105', shine: '#ffdb5c', tint: '#fdeeb5', stop: '#a8322c', onStop: '#ffffff', data: ['#0b6f73', '#8f8a7c', '#1a1a17', '#5fa9aa'] };
const DARK = { bg: '#0f0f0e', ink: '#f2f0e8', onInk: '#1a1a17', soft: '#6b675d', mut: '#a19d91', off: '#8b8779', line: '#3a3834', plan: '#45423b', panel: '#1c1b19', y: '#fac105', shine: '#ffdb5c', tint: '#3a2f08', stop: '#f08a82', onStop: '#1a1a17', data: ['#5cc3c6', '#a19d91', '#f2f0e8', '#2f8f92'] };
let C = LIGHT;
const clamp = (x) => Math.min(1, Math.max(0, x)), ease = (x) => x * x * (3 - 2 * x), back = (x) => 1 + 2.2 * (x - 1) ** 3 + 1.2 * (x - 1) ** 2, TAU = Math.PI * 2;

/** Points along a line with round corners, every 3 units, with the distance they cover. */
function trace(pts, rad) {
	const out = [], marks = [], put = (x, y) => out.push([x, y]);
	const line = (a, b) => { const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 3)); for (let i = 0; i < n; i++) put(a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n); };
	let from = pts[0];
	for (let k = 1; k < pts.length - 1; k++) {
		const [a, b, c] = [pts[k - 1], pts[k], pts[k + 1]], u = Math.atan2(a[1] - b[1], a[0] - b[0]); let turn = Math.atan2(c[1] - b[1], c[0] - b[0]) - u;
		while (turn > Math.PI) turn -= TAU; while (turn < -Math.PI) turn += TAU;
		const half = Math.abs(turn) / 2, d = rad / Math.tan(half), m = u + turn / 2, cx = b[0] + (Math.cos(m) * rad) / Math.sin(half), cy = b[1] + (Math.sin(m) * rad) / Math.sin(half);
		const s = [b[0] + Math.cos(u) * d, b[1] + Math.sin(u) * d], e = [b[0] + Math.cos(u + turn) * d, b[1] + Math.sin(u + turn) * d];
		line(from, s); marks.push(out.length);
		const a0 = Math.atan2(s[1] - cy, s[0] - cx); let sweep = Math.atan2(e[1] - cy, e[0] - cx) - a0; while (sweep > Math.PI) sweep -= TAU; while (sweep < -Math.PI) sweep += TAU;
		const n = Math.max(2, Math.round((Math.abs(sweep) * rad) / 3)); for (let i = 0; i < n; i++) put(cx + Math.cos(a0 + (sweep * i) / n) * rad, cy + Math.sin(a0 + (sweep * i) / n) * rad);
		marks.push(out.length); from = e;
	}
	line(from, pts.at(-1)); put(...pts.at(-1)); const dist = [0]; for (let i = 1; i < out.length; i++) dist.push(dist[i - 1] + Math.hypot(out[i][0] - out[i - 1][0], out[i][1] - out[i - 1][1]));
	const len = dist.at(-1), index = (s) => { let lo = 0, hi = dist.length - 2; while (lo < hi) { const m = (lo + hi + 1) >> 1; dist[m] <= s ? (lo = m) : (hi = m - 1); } return lo; };
	const at = (s) => { s = Math.min(len, Math.max(0, s)); const i = index(s), f = (s - dist[i]) / (dist[i + 1] - dist[i] || 1), [p, q] = [out[i], out[i + 1]]; return [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f, Math.atan2(q[1] - p[1], q[0] - p[0])]; };
	const draw = (a, b) => { g.beginPath(); g.moveTo(...at(a).slice(0, 2)); for (let i = index(a) + 1; i <= index(b); i++) g.lineTo(...out[i]); g.lineTo(...at(b).slice(0, 2)); };
	return { len, at, draw, mark: marks.map((i) => dist[i]) };
}

/* ---- Two drawings of the same machine ---- */
/* Postgres, S3, MongoDB, MySQL: the same marks as ConnectorGrid.astro. */
const SRC = [
	{ vb: '0 0 24 24', color: '#4169E1', path: new Path2D('M23.5594 14.7228a.5269.5269 0 0 0-.0563-.1191c-.139-.2632-.4768-.3418-1.0074-.2321-1.6533.3411-2.2935.1312-2.5256-.0191 1.342-2.0482 2.445-4.522 3.0411-6.8297.2714-1.0507.7982-3.5237.1222-4.7316a1.5641 1.5641 0 0 0-.1509-.235C21.6931.9086 19.8007.0248 17.5099.0005c-1.4947-.0158-2.7705.3461-3.1161.4794a9.449 9.449 0 0 0-.5159-.0816 8.044 8.044 0 0 0-1.3114-.1278c-1.1822-.0184-2.2038.2642-3.0498.8406-.8573-.3211-4.7888-1.645-7.2219.0788C.9359 2.1526.3086 3.8733.4302 6.3043c.0409.818.5069 3.334 1.2423 5.7436.4598 1.5065.9387 2.7019 1.4334 3.582.553.9942 1.1259 1.5933 1.7143 1.7895.4474.1491 1.1327.1441 1.8581-.7279.8012-.9635 1.5903-1.8258 1.9446-2.2069.4351.2355.9064.3625 1.39.3772a.0569.0569 0 0 0 .0004.0041 11.0312 11.0312 0 0 0-.2472.3054c-.3389.4302-.4094.5197-1.5002.7443-.3102.064-1.1344.2339-1.1464.8115-.0025.1224.0329.2309.0919.3268.2269.4231.9216.6097 1.015.6331 1.3345.3335 2.5044.092 3.3714-.6787-.017 2.231.0775 4.4174.3454 5.0874.2212.5529.7618 1.9045 2.4692 1.9043.2505 0 .5263-.0291.8296-.0941 1.7819-.3821 2.5557-1.1696 2.855-2.9059.1503-.8707.4016-2.8753.5388-4.1012.0169-.0703.0357-.1207.057-.1362.0007-.0005.0697-.0471.4272.0307a.3673.3673 0 0 0 .0443.0068l.2539.0223.0149.001c.8468.0384 1.9114-.1426 2.5312-.4308.6438-.2988 1.8057-1.0323 1.5951-1.6698zM2.371 11.8765c-.7435-2.4358-1.1779-4.8851-1.2123-5.5719-.1086-2.1714.4171-3.6829 1.5623-4.4927 1.8367-1.2986 4.8398-.5408 6.108-.13-.0032.0032-.0066.0061-.0098.0094-2.0238 2.044-1.9758 5.536-1.9708 5.7495-.0002.0823.0066.1989.0162.3593.0348.5873.0996 1.6804-.0735 2.9184-.1609 1.1504.1937 2.2764.9728 3.0892.0806.0841.1648.1631.2518.2374-.3468.3714-1.1004 1.1926-1.9025 2.1576-.5677.6825-.9597.5517-1.0886.5087-.3919-.1307-.813-.5871-1.2381-1.3223-.4796-.839-.9635-2.0317-1.4155-3.5126zm6.0072 5.0871c-.1711-.0428-.3271-.1132-.4322-.1772.0889-.0394.2374-.0902.4833-.1409 1.2833-.2641 1.4815-.4506 1.9143-1.0002.0992-.126.2116-.2687.3673-.4426a.3549.3549 0 0 0 .0737-.1298c.1708-.1513.2724-.1099.4369-.0417.156.0646.3078.26.3695.4752.0291.1016.0619.2945-.0452.4444-.9043 1.2658-2.2216 1.2494-3.1676 1.0128zm2.094-3.988-.0525.141c-.133.3566-.2567.6881-.3334 1.003-.6674-.0021-1.3168-.2872-1.8105-.8024-.6279-.6551-.9131-1.5664-.7825-2.5004.1828-1.3079.1153-2.4468.079-3.0586-.005-.0857-.0095-.1607-.0122-.2199.2957-.2621 1.6659-.9962 2.6429-.7724.4459.1022.7176.4057.8305.928.5846 2.7038.0774 3.8307-.3302 4.7363-.084.1866-.1633.3629-.2311.5454zm7.3637 4.5725c-.0169.1768-.0358.376-.0618.5959l-.146.4383a.3547.3547 0 0 0-.0182.1077c-.0059.4747-.054.6489-.115.8693-.0634.2292-.1353.4891-.1794 1.0575-.11 1.4143-.8782 2.2267-2.4172 2.5565-1.5155.3251-1.7843-.4968-2.0212-1.2217a6.5824 6.5824 0 0 0-.0769-.2266c-.2154-.5858-.1911-1.4119-.1574-2.5551.0165-.5612-.0249-1.9013-.3302-2.6462.0044-.2932.0106-.5909.019-.8918a.3529.3529 0 0 0-.0153-.1126 1.4927 1.4927 0 0 0-.0439-.208c-.1226-.4283-.4213-.7866-.7797-.9351-.1424-.059-.4038-.1672-.7178-.0869.067-.276.1831-.5875.309-.9249l.0529-.142c.0595-.16.134-.3257.213-.5012.4265-.9476 1.0106-2.2453.3766-5.1772-.2374-1.0981-1.0304-1.6343-2.2324-1.5098-.7207.0746-1.3799.3654-1.7088.5321a5.6716 5.6716 0 0 0-.1958.1041c.0918-1.1064.4386-3.1741 1.7357-4.4823a4.0306 4.0306 0 0 1 .3033-.276.3532.3532 0 0 0 .1447-.0644c.7524-.5706 1.6945-.8506 2.802-.8325.4091.0067.8017.0339 1.1742.081 1.939.3544 3.2439 1.4468 4.0359 2.3827.8143.9623 1.2552 1.9315 1.4312 2.4543-1.3232-.1346-2.2234.1268-2.6797.779-.9926 1.4189.543 4.1729 1.2811 5.4964.1353.2426.2522.4522.2889.5413.2403.5825.5515.9713.7787 1.2552.0696.087.1372.1714.1885.245-.4008.1155-1.1208.3825-1.0552 1.717-.0123.1563-.0423.4469-.0834.8148-.0461.2077-.0702.4603-.0994.7662zm.8905-1.6211c-.0405-.8316.2691-.9185.5967-1.0105a2.8566 2.8566 0 0 0 .135-.0406 1.202 1.202 0 0 0 .1342.103c.5703.3765 1.5823.4213 3.0068.1344-.2016.1769-.5189.3994-.9533.6011-.4098.1903-1.0957.333-1.7473.3636-.7197.0336-1.0859-.0807-1.1721-.151zm.5695-9.2712c-.0059.3508-.0542.6692-.1054 1.0017-.055.3576-.112.7274-.1264 1.1762-.0142.4368.0404.8909.0932 1.3301.1066.887.216 1.8003-.2075 2.7014a3.5272 3.5272 0 0 1-.1876-.3856c-.0527-.1276-.1669-.3326-.3251-.6162-.6156-1.1041-2.0574-3.6896-1.3193-4.7446.3795-.5427 1.3408-.5661 2.1781-.463zm.2284 7.0137a12.3762 12.3762 0 0 0-.0853-.1074l-.0355-.0444c.7262-1.1995.5842-2.3862.4578-3.4385-.0519-.4318-.1009-.8396-.0885-1.2226.0129-.4061.0666-.7543.1185-1.0911.0639-.415.1288-.8443.1109-1.3505.0134-.0531.0188-.1158.0118-.1902-.0457-.4855-.5999-1.938-1.7294-3.253-.6076-.7073-1.4896-1.4972-2.6889-2.0395.5251-.1066 1.2328-.2035 2.0244-.1859 2.0515.0456 3.6746.8135 4.8242 2.2824a.908.908 0 0 1 .0667.1002c.7231 1.3556-.2762 6.2751-2.9867 10.5405zm-8.8166-6.1162c-.025.1794-.3089.4225-.6211.4225a.5821.5821 0 0 1-.0809-.0056c-.1873-.026-.3765-.144-.5059-.3156-.0458-.0605-.1203-.178-.1055-.2844.0055-.0401.0261-.0985.0925-.1488.1182-.0894.3518-.1226.6096-.0867.3163.0441.6426.1938.6113.4186zm7.9305-.4114c.0111.0792-.049.201-.1531.3102-.0683.0717-.212.1961-.4079.2232a.5456.5456 0 0 1-.075.0052c-.2935 0-.5414-.2344-.5607-.3717-.024-.1765.2641-.3106.5611-.352.297-.0414.6111.0088.6356.1851z') },
	{ vb: '0 0 128 128', color: '#f90', path: new Path2D('M108.59 26.148c-1.852 0-3.622.211-5.305.715-1.684.504-3.117 1.223-4.379 2.188a10.829 10.829 0 0 0-3.031 3.453c-.757 1.348-1.137 2.906-1.137 4.676 0 2.187.716 4.25 2.106 6.105 1.386 1.895 3.66 3.324 6.734 4.293l6.106 1.895c2.062.675 3.496 1.391 4.254 2.191.757.801 1.136 1.765 1.136 2.945 0 1.726-.758 3.074-2.191 4-1.43.925-3.492 1.391-6.145 1.391-1.687 0-3.328-.168-5.011-.504a23.102 23.102 0 0 1-4.633-1.476c-.421-.168-.801-.336-1.051-.418a2.357 2.357 0 0 0-.758-.13c-.634 0-.969.423-.969 1.305v2.149a2.919 2.919 0 0 0 .254 1.18c.168.38.629.8 1.305 1.18 1.094.628 2.734 1.179 4.84 1.683 2.105.504 4.297.758 6.484.758 2.15 0 4.129-.297 6.024-.883 1.808-.551 3.367-1.309 4.672-2.36 1.304-1.01 2.316-2.273 3.074-3.707.714-1.429 1.094-3.07 1.094-4.882 0-2.188-.633-4.168-1.938-5.895-1.304-1.727-3.491-3.074-6.523-4.043l-5.98-1.895c-2.23-.713-3.79-1.516-4.634-2.316-.84-.797-1.261-1.808-1.261-2.988 0-1.726.671-2.95 1.98-3.746 1.305-.801 3.199-1.18 5.598-1.18 2.988 0 5.683.547 8.086 1.64.714.337 1.261.508 1.597.508.633 0 .969-.463.969-1.347v-1.98c0-.59-.125-1.051-.379-1.391-.25-.378-.672-.715-1.262-1.051-.422-.254-1.011-.504-1.77-.758a32.528 32.528 0 0 0-2.398-.676c-.886-.168-1.769-.336-2.738-.46a21.347 21.347 0 0 0-2.82-.169zm-86.822.082c-2.316 0-4.508.254-6.57.801-2.063.505-3.831 1.137-5.303 1.895-.59.297-.97.59-1.18.883-.211.296-.293.8-.293 1.476v2.063c0 .882.293 1.304.883 1.304.168 0 .378-.043.674-.125.293-.086.796-.254 1.472-.547a33.416 33.416 0 0 1 4.547-1.433A19.176 19.176 0 0 1 20.547 32c3.242 0 5.513.633 6.863 1.938 1.304 1.303 1.98 3.534 1.98 6.734v3.074c-1.683-.379-3.283-.715-4.843-.926-1.558-.21-3.031-.336-4.461-.336-4.34 0-7.75 1.094-10.316 3.286-2.571 2.187-3.832 5.093-3.832 8.671 0 3.368 1.05 6.063 3.113 8.086 2.066 2.02 4.887 3.032 8.422 3.032 4.97 0 9.097-1.938 12.379-5.813a34.153 34.153 0 0 0 1.304 2.484 13.28 13.28 0 0 0 1.516 1.98c.422.38.844.59 1.266.59.334 0 .714-.128 1.093-.378l2.653-1.77c.546-.42.8-.843.8-1.261a1.86 1.86 0 0 0-.293-.97 22.469 22.469 0 0 1-1.347-3.03c-.297-.925-.465-2.19-.465-3.75h-.086V40c0-4.633-1.176-8.086-3.492-10.36-2.36-2.273-6.025-3.41-11.033-3.41zm19.58 1.012c-.676 0-1.012.379-1.012 1.051 0 .297.129.844.379 1.687l9.894 32.547c.254.8.547 1.387.887 1.641.336.297.84.422 1.598.422h3.62c.759 0 1.347-.125 1.684-.422.34-.293.591-.84.801-1.684l6.485-27.117 6.527 27.16c.168.84.46 1.387.8 1.684.337.292.883.422 1.684.422h3.621c.715 0 1.262-.167 1.598-.422.34-.253.633-.8.887-1.64L90.949 30.02c.168-.46.25-.797.293-1.051.043-.254.086-.466.086-.676 0-.715-.379-1.05-1.055-1.05H86.36c-.757 0-1.308.166-1.644.421-.293.25-.59.8-.84 1.64L76.59 57.517l-6.653-28.211c-.166-.8-.464-1.39-.8-1.64-.336-.298-.884-.423-1.684-.423h-3.367c-.758 0-1.348.167-1.688.422-.335.25-.588.8-.796 1.64l-6.57 27.876-7.075-27.875c-.25-.8-.504-1.39-.84-1.64-.297-.298-.844-.423-1.644-.423h-4.125zM21.64 47.496a31.816 31.816 0 0 1 3.96.25 34.401 34.401 0 0 1 3.872.719v1.765c0 1.435-.168 2.653-.422 3.665-.25 1.01-.758 1.895-1.43 2.695-1.137 1.262-2.484 2.187-4 2.695-1.516.504-2.949.758-4.336.758-1.937 0-3.41-.508-4.422-1.559-1.054-1.01-1.558-2.484-1.558-4.464 0-2.106.675-3.704 2.062-4.84 1.391-1.137 3.454-1.684 6.274-1.684zM118 73.348c-4.432.063-9.664 1.052-13.621 3.832-1.223.883-1.012 2.062.336 1.894 4.508-.547 14.44-1.726 16.21.547 1.77 2.23-1.976 11.62-3.663 15.79-.504 1.26.59 1.769 1.726.8 7.41-6.231 9.348-19.242 7.832-21.137-.757-.925-4.388-1.79-8.82-1.726zM1.63 75.859c-.926.116-1.347 1.236-.368 2.121 16.508 14.902 38.359 23.872 62.613 23.872 17.305 0 37.43-5.43 51.281-15.66 2.273-1.689.298-4.254-2.02-3.204-15.533 6.57-32.421 9.77-47.788 9.77-22.778 0-44.8-6.273-62.653-16.633-.39-.231-.755-.304-1.064-.266z') },
	{ vb: '0 0 24 24', color: '#47A248', path: new Path2D('M17.193 9.555c-1.264-5.58-4.252-7.414-4.573-8.115-.28-.394-.53-.954-.735-1.44-.036.495-.055.685-.523 1.184-.723.566-4.438 3.682-4.74 10.02-.282 5.912 4.27 9.435 4.888 9.884l.07.05A73.49 73.49 0 0111.91 24h.481c.114-1.032.284-2.056.51-3.07.417-.296.604-.463.85-.693a11.342 11.342 0 003.639-8.464c.01-.814-.103-1.662-.197-2.218zm-5.336 8.195s0-8.291.275-8.29c.213 0 .49 10.695.49 10.695-.381-.045-.765-1.76-.765-2.405z') },
	{ vb: '0 0 24 24', color: '#4479A1', path: new Path2D('M16.405 5.501c-.115 0-.193.014-.274.033v.013h.014c.054.104.146.18.214.273.054.107.1.214.154.32l.014-.015c.094-.066.14-.172.14-.333-.04-.047-.046-.094-.08-.14-.04-.067-.126-.1-.18-.153zM5.77 18.695h-.927a50.854 50.854 0 00-.27-4.41h-.008l-1.41 4.41H2.45l-1.4-4.41h-.01a72.892 72.892 0 00-.195 4.41H0c.055-1.966.192-3.81.41-5.53h1.15l1.335 4.064h.008l1.347-4.064h1.095c.242 2.015.384 3.86.428 5.53zm4.017-4.08c-.378 2.045-.876 3.533-1.492 4.46-.482.716-1.01 1.073-1.583 1.073-.153 0-.34-.046-.566-.138v-.494c.11.017.24.026.386.026.268 0 .483-.075.647-.222.197-.18.295-.382.295-.605 0-.155-.077-.47-.23-.944L6.23 14.615h.91l.727 2.36c.164.536.233.91.205 1.123.4-1.064.678-2.227.835-3.483zm12.325 4.08h-2.63v-5.53h.885v4.85h1.745zm-3.32.135l-1.016-.5c.09-.076.177-.158.255-.25.433-.506.648-1.258.648-2.253 0-1.83-.718-2.746-2.155-2.746-.704 0-1.254.232-1.65.697-.43.508-.646 1.256-.646 2.245 0 .972.19 1.686.574 2.14.35.41.877.615 1.583.615.264 0 .506-.033.725-.098l1.325.772.36-.622zM15.5 17.588c-.225-.36-.337-.94-.337-1.736 0-1.393.424-2.09 1.27-2.09.443 0 .77.167.977.5.224.362.336.936.336 1.723 0 1.404-.424 2.108-1.27 2.108-.445 0-.77-.167-.978-.5zm-1.658-.425c0 .47-.172.856-.516 1.156-.344.3-.803.45-1.384.45-.543 0-1.064-.172-1.573-.515l.237-.476c.438.22.833.328 1.19.328.332 0 .593-.073.783-.22a.754.754 0 00.3-.615c0-.33-.23-.61-.648-.845-.388-.213-1.163-.657-1.163-.657-.422-.307-.632-.636-.632-1.177 0-.45.157-.81.47-1.085.315-.278.72-.415 1.22-.415.512 0 .98.136 1.4.41l-.213.476a2.726 2.726 0 00-1.064-.23c-.283 0-.502.068-.654.206a.685.685 0 00-.248.524c0 .328.234.61.666.85.393.215 1.187.67 1.187.67.433.305.648.63.648 1.168zm9.382-5.852c-.535-.014-.95.04-1.297.188-.1.04-.26.04-.274.167.055.053.063.14.11.214.08.134.218.313.346.407.14.11.28.216.427.31.26.16.555.255.81.416.145.094.293.213.44.313.073.05.12.14.214.172v-.02c-.046-.06-.06-.147-.105-.214-.067-.067-.134-.127-.2-.193a3.223 3.223 0 00-.695-.675c-.214-.146-.682-.35-.77-.595l-.013-.014c.146-.013.32-.066.46-.106.227-.06.435-.047.67-.106.106-.027.213-.06.32-.094v-.06c-.12-.12-.21-.283-.334-.395a8.867 8.867 0 00-1.104-.823c-.21-.134-.476-.22-.697-.334-.08-.04-.214-.06-.26-.127-.12-.146-.19-.34-.275-.514a17.69 17.69 0 01-.547-1.163c-.12-.262-.193-.523-.34-.763-.69-1.137-1.437-1.826-2.586-2.5-.247-.14-.543-.2-.856-.274-.167-.008-.334-.02-.5-.027-.11-.047-.216-.174-.31-.235-.38-.24-1.364-.76-1.644-.072-.18.434.267.862.422 1.082.115.153.26.328.34.5.047.116.06.235.107.356.106.294.207.622.347.897.073.14.153.287.247.413.054.073.146.107.167.227-.094.136-.1.334-.154.5-.24.757-.146 1.693.194 2.25.107.166.362.534.703.393.3-.12.234-.5.32-.835.02-.08.007-.133.048-.187v.015c.094.188.188.367.274.555.206.328.566.668.867.895.16.12.287.328.487.402v-.02h-.015c-.043-.058-.1-.086-.154-.133a3.445 3.445 0 01-.35-.4 8.76 8.76 0 01-.747-1.218c-.11-.21-.202-.436-.29-.643-.04-.08-.04-.2-.107-.24-.1.146-.247.273-.32.453-.127.288-.14.642-.188 1.01-.027.007-.014 0-.027.014-.214-.052-.287-.274-.367-.46-.2-.475-.233-1.238-.06-1.785.047-.14.247-.582.167-.716-.042-.127-.174-.2-.247-.303a2.478 2.478 0 01-.24-.427c-.16-.374-.24-.788-.414-1.162-.08-.173-.22-.354-.334-.513-.127-.18-.267-.307-.368-.52-.033-.073-.08-.194-.027-.274.014-.054.042-.075.094-.09.088-.072.335.022.422.062.247.1.455.194.662.334.094.066.195.193.315.226h.14c.214.047.455.014.655.073.355.114.675.28.962.46a5.953 5.953 0 012.085 2.286c.08.154.115.295.188.455.14.33.313.663.455.982.14.315.275.636.476.897.1.14.502.213.682.286.133.06.34.115.46.188.23.14.454.3.67.454.11.076.443.243.463.378z') },
];
function wide() {
	const main = [[352, 92], [978, 92], [470, 442], [1106, 442]], tiles = [0, 1, 2, 3].map((i) => [40, -14 + i * 134]), s = 100;
	return { w: 1440, h: 520, W: 78, bead: 32, main: trace(main, 62), glass: [0, 3], tiles, size: s, bar: 15,
		feeds: tiles.map(([x, y]) => { const cy = y + s / 2; return trace([[x + s, cy], [236, cy], [236, 92], [352, 92]], Math.min(34, Math.abs(cy - 92) / 2 - 0.5)); }),
		table: { x: 1120, y: 96, w: 288, h: 392, head: 72, label: 74, font: 20 }, pill: 1.08, bubble: { x: 866, y: 252, w: 226, h: 140, font: 18.5, stays: true }, rest: [1070, 330], replay: [1264, 62], top: 300, bottom: 96 };
}
function tall() {
	const tiles = [0, 1, 2, 3].map((i) => [22 + i * 106, 0]), s = 78;
	return { w: 440, h: 740, W: 56, bead: 23, main: trace([[64, 190], [374, 190], [76, 396], [220, 396], [364, 396], [364, 478]], 42), glass: [0, 3], tiles, size: s, bar: 11,
		feeds: tiles.map(([x]) => trace(x < 60 ? [[x + s / 2, s], [x + s / 2, 124], [30, 124], [30, 190], [64, 190]] : [[x + s / 2, s], [x + s / 2, 124], [30, 124], [30, 190], [64, 190]], 14)),
		table: { x: 22, y: 478, w: 396, h: 258, head: 58, label: 74, font: 19 }, pill: 0.84, bubble: { x: 62, y: 566, w: 316, h: 142, font: 19, stays: false }, rest: [396, 330], replay: [48, 300], top: 264, bottom: 88 };
}

/* ---- Time ---- */
const TYPE = 1.2, FLY = 0.35, PLUG = 0.35, DRAW = 1.1, READY = TYPE + FLY + PLUG + DRAW;
const ROWS = [['Ana Pop', '$120.00'], ['Marc Weber', '$64.50'], ['Lucy Chen', '$210.00'], ['Omar Haddad', '$38.90'], ['Eva Novak', '$95.00'], ['Tom Reed', '$152.40']];
const M = ROWS.length + 1, TWIN = 2;   // the third piece is a second copy of the second order
const GAP = 0.12, TRIP = 1.9, HOP = 0.45, THINK = 2.3;
let L = wide(), speed, lead, STOP, ASK, YES, END;
const queue = (j) => L.mid - 78 * L.pill - L.bead - j * L.bead * 1.28;
function use(layout) {
	L = layout; speed = L.main.len / TRIP; lead = Math.max(...L.feeds.map((f) => f.len)) / speed; [L.g0, L.g1] = [L.main.mark[0], L.main.mark[3]]; L.mid = (L.main.mark[1] + L.main.mark[2]) / 2;
	STOP = READY + 0.15 + lead + queue(0) / speed; ASK = STOP + 0.75; YES = ASK + THINK; END = YES + 0.45 + (L.main.len - queue(M - 1)) / speed + HOP;
}

const stroke = (c, w, cap = 'butt') => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = cap; g.lineJoin = 'round'; g.stroke(); };
const rect = (x, y, w, h, r, fill, line) => { g.beginPath(); g.roundRect(x, y, w, h, r); if (fill) { g.fillStyle = fill; g.fill(); } if (line) stroke(line, 1.5); };
const text = (s, x, y, size, weight, fill, align = 'left') => { g.font = `${weight} ${size}px 'Inter Variable'`; g.fillStyle = fill; g.textAlign = align; g.textBaseline = 'middle'; g.fillText(s, x, y); return g.measureText(s).width; };
const at = (x, y, r, z, f) => { g.save(); g.translate(x, y); g.rotate(r); g.scale(z, z); f(); g.restore(); };
/** Each source sends its own shape; past the check they are all the same. */
function bead(kind, s) {
	g.beginPath();
	if (kind === 0) g.arc(0, 0, s * 0.5, 0, TAU);
	else if (kind === 1) { g.moveTo(0, -s * 0.52); g.lineTo(s * 0.56, s * 0.42); g.lineTo(-s * 0.56, s * 0.42); g.closePath(); }
	else if (kind === 2) { g.moveTo(0, -s * 0.6); g.lineTo(s * 0.6, 0); g.lineTo(0, s * 0.6); g.lineTo(-s * 0.6, 0); g.closePath(); }
	else if (kind === 3) { g.roundRect(-s * 0.62, -s * 0.28, s * 1.24, s * 0.56, s * 0.28); }
	else g.roundRect(-s * 0.44, -s * 0.44, s * 0.88, s * 0.88, s * 0.18);
	g.fill();
}
function star(x, y, z, r) { at(x, y, r, 1, () => { g.beginPath(); g.moveTo(z, 0); for (let i = 1; i < 5; i++) { const a = (i * TAU) / 4, m = a - TAU / 8; g.quadraticCurveTo(Math.cos(m) * z * 0.12, Math.sin(m) * z * 0.12, Math.cos(a) * z, Math.sin(a) * z); } g.fillStyle = C.ink; g.fill(); }); }
const row = (i) => { const T = L.table, h = (T.h - T.head) / ROWS.length; return [T.y + T.head + h * (i + 0.5), h]; };

function draw(t, button) {
	const { main, W, table: T, bubble: B } = L, plug = ease(clamp((t - TYPE - FLY) / PLUG)), k = ease(clamp((t - READY + DRAW) / DRAW)) * main.len;
	const run = t - READY, up = clamp((run + 0.15) * 3), go = YES + 0.45, held = t >= STOP && t < YES, done = t >= END;
	typed.textContent = TEXT.slice(0, Math.ceil(TEXT.length * clamp(t / TYPE))); send.classList.toggle('press', t > TYPE && t < TYPE + 0.18);

	// the blueprint, there from the first frame
	g.setLineDash([2, 9]); main.draw(0, main.len); stroke(C.plan, W); g.setLineDash([]); main.draw(0, main.len); stroke(C.bg, W - 4); main.draw(0, main.len); g.setLineDash([2, 9]); stroke(C.plan, 2.5, 'round'); g.setLineDash([]);

	// sources and what plugs them in
	if (plug) L.feeds.forEach((f) => { f.draw(0, f.len * plug); stroke(C.ink, L.bar); });
	const ride = [], land = [];
	for (let j = 0; j < M && run > 0; j++) {
		const src = (j === TWIN ? 3 : j * 3) % 4, f = L.feeds[src], twin = j === TWIN; let s = Math.min((run - 0.15 - lead - j * GAP) * speed, queue(j)), size = 1;
		if (twin) size = 1 - ease(clamp((t - YES) / 0.35)); if (t > go) s = queue(j) + (t - go) * speed;
		if (s < -f.len || !size) continue; const fill = twin ? C.stop : C.data[src];
		if (s < 0) { const [x, y] = f.at(f.len + s); g.fillStyle = C.bg; at(x, y, 0, 1, () => bead(0, L.bead * 1.04)); g.fillStyle = fill; at(x, y, 0, 1, () => bead(src, L.bead * 0.74)); }
		else if (s < main.len) ride.push([s, src, fill, size, j]);
		else land.push([j > TWIN ? j - 1 : j, clamp((s - main.len) / speed / HOP)]);
	}
	L.tiles.forEach(([x, y], i) => { const S = L.size, src = SRC[i]; rect(x, y, S, S, S * 0.16, '#ffffff', C.line); g.save(); const [a, b, w, h] = src.vb.split(' ').map(Number), f = (S * 0.54) / Math.max(w, h); g.translate(x + S / 2, y + S / 2); g.scale(f, f); g.translate(-a - w / 2, -b - h / 2); g.fillStyle = src.color; g.fill(src.path); g.restore(); });

	// the pipe: clear in the middle, where the load shows
	const part = (a, b, c, w) => { if (k > a) { main.draw(a, Math.min(b, k)); stroke(c, w); } };
	part(L.g0, L.g1, C.y, W); part(L.g0, L.g1, C.tint, W - 13);
	ride.forEach(([s, src, fill, size, j]) => { const [x, y, r] = main.at(s), past = s > L.mid, wob = past ? 0 : Math.sin(j * 5.3) * W * 0.1; g.fillStyle = past ? C.ink : fill; at(x - Math.sin(r) * wob, y + Math.cos(r) * wob, past ? r : s / 90, size, () => bead(past ? 4 : src, L.bead)); });
	part(0, L.g0, C.y, W); part(L.g1, main.len, C.y, W);
	for (const [a, b] of [[0, L.g0], [L.g1, main.mark[4] ?? main.len]]) { const e = Math.min(b, k), y = main.at((a + b) / 2)[1] - W * 0.27, x0 = main.at(a)[0] + W * 0.5, x1 = main.at(e)[0] - W * 0.5; if (e > a && x1 - x0 > W * 1.2) { g.beginPath(); g.moveTo(x0, y); g.lineTo(x1 - W * 0.6, y); g.moveTo(x1 - W * 0.28, y); g.lineTo(x1, y); stroke(C.shine, W * 0.09, 'round'); } }
	[[2, 0], [L.g0 - 8, L.g0], [L.g1 + 8, L.g1], [main.len - 4, main.len - W]].forEach(([s, from]) => { const z = clamp((k - from) / 120); if (!z) return; const [x, y, r] = main.at(s), b = W * 0.17; at(x, y, r, back(z), () => { rect(-b - 1.5, -W * 0.67, b, W * 1.34, b * 0.38, C.ink); rect(1.5, -W * 0.67, b, W * 1.34, b * 0.38, C.ink); }); });

	// the check
	const [px, py] = main.at(L.mid), z = clamp((k - L.mid) / 140);
	if (z) at(px + (held ? Math.sin(t * 60) * 5 * Math.max(0, 1 - (t - STOP) * 3) : 0), py, 0, back(z) * L.pill, () => { const label = held ? 'pz stopped it' : done ? 'pz passed it' : 'pz checks'; g.font = "700 24px 'Inter Variable'"; const w = g.measureText(label).width + 52; rect(-w / 2 - 7, -36, w + 14, 72, 36, C.bg); rect(-w / 2, -29, w, 58, 29, held ? C.stop : C.ink); text(label, 0, 1.5, 24, 700, held ? C.onStop : C.onInk, 'center'); });

	// the table: every piece that lands turns into an order
	if (up) { g.globalAlpha = clamp(up * 2); const F = T.font, on = done ? '#1a1a17' : C.onInk; at(T.x + T.w / 2, T.y + T.h / 2, 0, 0.9 + 0.1 * back(up), () => { g.translate(-T.x - T.w / 2, -T.y - T.h / 2);
		rect(T.x, T.y, T.w, T.h, 14, C.panel, C.line); g.beginPath(); g.roundRect(T.x, T.y, T.w, T.head, [14, 14, 0, 0]); g.fillStyle = done ? C.y : C.ink; g.fill();
		text('orders', T.x + 20, T.y + T.head / 2 + 1, F * 1.05, 700, on); if (done) text(`${ROWS.length} loaded`, T.x + T.w - 20, T.y + T.head / 2 + 1, F * 0.95, 600, on, 'right');
		for (let i = 1; i < ROWS.length; i++) { const [y, h] = row(i); g.beginPath(); g.moveTo(T.x + 1, y - h / 2); g.lineTo(T.x + T.w - 1, y - h / 2); stroke(C.line, 1.5); } }); g.globalAlpha = 1;
		g.save(); g.beginPath(); g.rect(L.name === 'tall' ? T.x : 0, L.name === 'tall' ? T.y + T.head : -200, 2000, 2000); g.clip();
		land.forEach(([i, q]) => { const [ex, ey] = main.at(main.len), [cy, h] = row(i), s0 = L.bead * 0.88, m = ease(q), open = ease(clamp((t - go - (main.len - queue(i < TWIN ? i : i + 1)) / speed - HOP) / 0.25)), cx = T.x + T.w / 2, w = s0 + (T.w - 3 - s0) * open, hh = s0 + (h - 3 - s0) * open;
			g.globalAlpha = 1 - open; at(ex + (cx - ex) * m, ey + (cy - ey) * q - Math.sin(q * Math.PI) * 34, (1 - q) * 2.4, 1, () => rect(-w / 2, -hh / 2, w, hh, 4, q < 1 ? C.ink : C.y)); g.globalAlpha = open; if (open) { text(ROWS[i][0], T.x + 20, cy + 1, F * 0.95, 500, C.ink); text(ROWS[i][1], T.x + T.w - 20, cy + 1, F * 0.95, 600, C.ink, 'right'); } g.globalAlpha = 1; }); g.restore(); }

	// the AI: builds the pipeline, then comes back when the check needs an answer
	const talk = t < YES + 0.3 ? clamp((t - ASK) * 5) * (1 - clamp((t - YES - 0.1) * 5)) : B.stays ? clamp((t - END - 0.1) * 5) : 0; L.hit = null;
	if (talk) at(B.x + 20, B.y + 20, 0, 0.85 + 0.15 * back(talk), () => { g.globalAlpha = talk; g.translate(-B.x - 20, -B.y - 20); const F = B.font, ask = t < END, h = ask ? B.h : B.h - F * 2.6; rect(B.x, B.y, B.w, h, 14, C.panel, C.ink);
		const lines = ask ? ['One order is in twice.', 'Keep just one?'] : ['Done. Six orders,', 'no copies.']; lines.forEach((l, i) => text(l, B.x + 18, B.y + F * (1.75 + i * 1.4), F, 600, C.ink));
		if (ask) { const by = B.y + F * 4.15, bw = F * 6.2, bh = F * 2.3, press = t > YES - 0.18 ? 0.93 : 1; at(B.x + 18 + bw / 2, by + bh / 2, 0, press, () => { rect(-bw / 2, -bh / 2, bw, bh, 8, C.y); text('Approve', 0, 1, F, 700, '#1a1a17', 'center'); }); L.hit = [B.x + 18, by, bw, bh]; } g.globalAlpha = 1; });
	const far = L.feeds[3], big = W * 0.62; let x, y, size = big, spin = t * 3;
	if (t <= TYPE) return;
	if (t < READY) { const fly = ease(clamp((t - TYPE) / FLY)); if (fly < 1) { const [tx, ty] = far.at(0); x = button[0] + (tx - button[0]) * fly; y = button[1] + (ty - button[1]) * fly - Math.sin(fly * Math.PI) * 60; } else [x, y] = plug < 1 ? far.at(far.len * plug) : main.at(k); size *= 0.4 + 0.6 * clamp((t - TYPE) * 4); }
	else { // rests by the table, goes to the question, to the bad piece, and back
		const rest = L.rest, home = [B.x + 2, B.y + 2], bad = main.at(queue(TWIN)), hop = (a, b, q) => [a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q - Math.sin(q * Math.PI) * 40], q = (from, len) => ease(clamp((t - from) / len));
		[x, y] = t < STOP + 0.3 ? hop(main.at(main.len), rest, q(READY, 0.5)) : t < YES ? hop(rest, home, q(STOP + 0.3, 0.45)) : t < YES + 0.5 ? hop(home, bad, q(YES, 0.22)) : hop(bad, B.stays && t > END ? home : rest, q(YES + 0.5, 0.5));
		if (B.stays && t > END) [x, y] = hop(rest, home, q(END, 0.35)); size = big * (0.62 + 0.2 * Math.sin(clamp((t - YES) / 0.5) * Math.PI)); spin = Math.sin(t * 1.5) * 0.15; }
	star(x, y, size * 1.16, spin);
}

/* ---- Fit it to the page ---- */
function frame(t) {
	const w = cv.clientWidth, h = cv.clientHeight, dpr = Math.min(devicePixelRatio, 2), want = narrow.matches ? 'tall' : 'wide'; if (L.name !== want) { use(want === 'tall' ? tall() : wide()); L.name = want; }
	if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
	const top = head.offsetHeight + (want === 'tall' ? 30 : 34), f = Math.min((w - (want === 'tall' ? 24 : 40)) / L.w, (h - top - L.bottom) / (L.h + (want === 'tall' ? 0 : 6))), x = (w - L.w * f) / 2, y = top + (h - top - L.bottom - L.h * f) / 2 + (want === 'tall' ? 0 : 14 * f);
	g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h); g.translate(x, y); g.scale(f, f); L.fit = [x, y, f];
	const a = cv.getBoundingClientRect(), b = send.getBoundingClientRect(); draw(t, [(b.left + b.width / 2 - a.left - x) / f, (b.top + b.height / 2 - a.top - y) / f]);
}
let t = 0, last = 0, on = true, playing = false; const rest = () => END + 1;
const place = () => { const f = L.fit; replay.style.left = `${f[0] + L.replay[0] * f[2]}px`; replay.style.top = `${f[1] + L.replay[1] * f[2]}px`; };
const show = () => { frame(t); place(); replay.hidden = still || playing; };
const tick = (ms) => { const dt = Math.min(0.05, (ms - last) / 1000); last = ms; if (on) { t += dt; if (t >= rest()) { t = rest(); playing = false; show(); return; } frame(t); } requestAnimationFrame(tick); };
const play = () => { t = 0; playing = true; replay.hidden = true; last = performance.now(); requestAnimationFrame(tick); };
const theme = () => { C = document.documentElement.dataset.theme === 'light' ? LIGHT : DARK; if (!playing) show(); };
replay.addEventListener('click', play);
const over = (e) => { if (!L.hit || !L.fit) return false; const r = cv.getBoundingClientRect(), x = (e.clientX - r.left - L.fit[0]) / L.fit[2], y = (e.clientY - r.top - L.fit[1]) / L.fit[2], [a, b, w, h] = L.hit; return x > a && x < a + w && y > b && y < b + h; };
cv.addEventListener('pointermove', (e) => { cv.style.cursor = over(e) ? 'pointer' : ''; }); cv.addEventListener('click', (e) => { if (playing && t < YES && over(e)) t = YES; });
Promise.all(['700', '600', '500'].map((w) => document.fonts.load(`${w} 20px 'Inter Variable'`))).then(() => {
	frame(0); t = rest(); theme(); new MutationObserver(theme).observe(document.documentElement, { attributeFilter: ['data-theme'] });
	// a resize can swap the drawing, and with it when the story ends
	addEventListener('resize', () => { if (!playing) { frame(t); t = rest(); show(); } });
	if (!still) { play(); new IntersectionObserver(([x]) => (on = x.isIntersecting)).observe(cv); }
});
