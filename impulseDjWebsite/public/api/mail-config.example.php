<?php
// Copy to mail-config.php on the server (never commit the real file).
return [
    'to' => 'booking@impulsedmg.uxp.mx',
    'from' => 'no-reply@uxp.mx',

    // reCAPTCHA v3 (secret key from the Google reCAPTCHA admin console). Empty = verification disabled.
    'recaptcha_secret' => '',
    'recaptcha_min_score' => 0.5,

    // Meta Conversions API. Both empty = server events disabled.
    'meta_pixel_id' => '',
    'meta_capi_token' => '',
    'meta_api_version' => 'v22.0',
];
