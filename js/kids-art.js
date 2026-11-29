// رسوم ملف الطفل: فانوس بلون الطفل، وعلامته (نجمة، هلال، قطرة، ورقة، زهرة، قلب). بلا وجوه ولا أشكال متقاطعة.
const SIGN = {
  star: '<path d="M12 2.5l2.8 6 6.5.7-4.9 4.4 1.4 6.4L12 16.8 6.2 20l1.4-6.4-4.9-4.4 6.5-.7z"/>',
  moon: '<path d="M15.5 3.2A9 9 0 1 0 20.8 15 7.2 7.2 0 0 1 15.5 3.2z"/>',
  drop: '<path d="M12 2.5c4.6 6 6.8 9.6 6.8 12.7a6.8 6.8 0 0 1-13.6 0C5.2 12.1 7.4 8.5 12 2.5z"/>',
  leaf: '<path d="M20 3.5C9 3.5 3.8 9 4.2 17.6c0 .9.4 1.9 1.2 2.6C14.6 20.6 20 14.6 20 3.5z"/>',
  flower: '<circle cx="12" cy="6.4" r="3.6"/><circle cx="17.3" cy="10.3" r="3.6"/><circle cx="15.3" cy="16.6" r="3.6"/><circle cx="8.7" cy="16.6" r="3.6"/><circle cx="6.7" cy="10.3" r="3.6"/><ellipse cx="12" cy="12" rx="2.6" ry="2.6" fill="#fff4cf"/>',
  heart: '<path d="M12 20.5S3.5 15 3.5 9.2A4.6 4.6 0 0 1 12 6.6a4.6 4.6 0 0 1 8.5 2.6C20.5 15 12 20.5 12 20.5z"/>'
};

/** علامة الطفل SVG بلونه. */
export const signSvg = (sign, color) =>
  `<svg class="kid-sign" viewBox="0 0 24 24" aria-hidden="true" fill="${color}">${SIGN[sign] || SIGN.star}</svg>`;

/** فانوس صغير يتوهّج بلون الطفل، وعلامته على زجاجه. */
export const lanternSvg = (color, sign) => `
  <svg class="kid-lantern" viewBox="0 0 80 112" aria-hidden="true">
    <ellipse cx="40" cy="62" rx="38" ry="44" fill="${color}" opacity=".22"/>
    <path d="M40 4v10" stroke="#c9a24a" stroke-width="4" stroke-linecap="round"/>
    <path d="M24 22q16-14 32 0z" fill="#c9a24a"/>
    <path d="M24 24h32q14 26 0 52H24q-14-26 0-52z" fill="${color}"/>
    <path d="M28 28h24q10 22 0 44H28q-10-22 0-44z" fill="#fff4cf" opacity=".55"/>
    <g transform="translate(28 38)">${(SIGN[sign] || SIGN.star).replace(/<(path|circle)/g, `<$1 fill="${color}"`)}</g>
    <path d="M24 78h32l-6 12H30z" fill="#c9a24a"/>
  </svg>`;
