// Hosts the image endpoint (/_image) may resize photos from. Photos on any other
// host still work, they just get served as the full-size original.
export const PHOTO_HOSTS = ["ghfiles.legacy-resource.yhw.tw", "images-v6.yuanhau.com"];

// Hosts the photo viewer may read camera info (EXIF) from: the photo packs' and the ones
// articles use. The server downloads from these, so never let it be any host.
export const EXIF_HOSTS = [...PHOTO_HOSTS, "wp.yuanhau.com", "cdn.hwweb.i234.me", "1qz92oj9ol.ufs.sh"];
