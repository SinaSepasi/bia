/** ۱۲ مقصد ثابت نسخهٔ اول. region: n شمال، c مرکز، w غرب. ascent: صعود تقریبی مسیر رفت به متر. */
export interface Place { id: string; name: string; aliases: string[]; lat: number; lon: number; region: 'n' | 'c' | 'w'; mountain: boolean; route: string | null; about: string }
export const PLACES: Place[] = [
  { id: 'darakeh', name: 'درکه', aliases: ['درکه'], lat: 35.8135, lon: 51.3815, region: 'n', mountain: true, route: 'darakeh1', about: 'مسیر رودخانه و کافه‌های میان راه' },
  { id: 'darband', name: 'دربند', aliases: ['دربند', 'سربند', 'پس قلعه'], lat: 35.83, lon: 51.4258, region: 'n', mountain: true, route: 'darband1', about: 'راه اصلی شیرپلا، از میدان سربند' },
  { id: 'kolakchal', name: 'کلکچال', aliases: ['کلکچال', 'جمشیدیه', 'کلک چال'], lat: 35.8285, lon: 51.464, region: 'n', mountain: true, route: 'kolakchal', about: 'از بالای پارک جمشیدیه تا اردوگاه' },
  { id: 'tochal', name: 'بام تهران', aliases: ['بام تهران', 'بام', 'ولنجک', 'توچال', 'تله کابین'], lat: 35.8155, lon: 51.401, region: 'n', mountain: true, route: 'velenjak', about: 'جادهٔ آسفالت با چشم‌انداز شهر' },
  { id: 'farahzad', name: 'فرحزاد', aliases: ['فرحزاد'], lat: 35.7925, lon: 51.34, region: 'n', mountain: true, route: null, about: 'درهٔ فرحزاد و باغ‌های بالای آن' },
  { id: 'mellat', name: 'پارک ملت', aliases: ['پارک ملت', 'ملت'], lat: 35.7782, lon: 51.4103, region: 'n', mountain: false, route: 'mellat', about: 'مسیر دور پارک، کنار خیابان ولیعصر' },
  { id: 'taleghani', name: 'پارک طالقانی', aliases: ['پارک طالقانی', 'طالقانی', 'پل طبیعت'], lat: 35.754, lon: 51.4235, region: 'c', mountain: false, route: 'taleghani', about: 'جنگل شهری تا پل طبیعت' },
  { id: 'laleh', name: 'پارک لاله', aliases: ['پارک لاله', 'لاله'], lat: 35.7113, lon: 51.3925, region: 'c', mountain: false, route: 'laleh', about: 'پارک مرکز شهر، زمین صاف' },
  { id: 'pardisan', name: 'پردیسان', aliases: ['پردیسان', 'پارک پردیسان'], lat: 35.7446, lon: 51.3512, region: 'w', mountain: false, route: 'pardisan', about: 'فضای باز بزرگ با شیب ملایم' },
  { id: 'nahj', name: 'نهج‌البلاغه', aliases: ['نهج البلاغه', 'نهج'], lat: 35.7505, lon: 51.3419, region: 'w', mountain: false, route: 'nahj', about: 'بوستان خطی کنار رودخانه' },
  { id: 'lake', name: 'دریاچهٔ چیتگر', aliases: ['دریاچه چیتگر', 'دریاچه'], lat: 35.7405, lon: 51.215, region: 'w', mountain: false, route: 'lake', about: 'مسیر هموار دور دریاچه' },
  { id: 'chitgar', name: 'پارک چیتگر', aliases: ['پارک چیتگر', 'چیتگر'], lat: 35.7335, lon: 51.214, region: 'w', mountain: false, route: 'chitgar', about: 'پارک جنگلی غرب تهران' },
];
export const placeOf = (id: string) => PLACES.find((p) => p.id === id);
