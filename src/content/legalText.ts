// Terms & Conditions and Privacy Policy as shown until Admin publishes its own text
// (Content > Pages, slugs "terms" and "privacy").
//
// Every statement describes what the app and the server do today. Change the text together
// with the behaviour it describes. How long problem reports, reports and audit records are
// kept is not decided yet, so no period is given.
import { APP_NAME } from "../constants/brand";

export type LegalKind = "terms" | "privacy";
export type LegalSection = { title: string; body: string[] };

export const LEGAL_UPDATED = "2026-12-28";

const termsEn: LegalSection[] = [
  {
    title: "Accepting these terms",
    body: [
      `By creating an account you agree to use ${APP_NAME} in good faith and to give accurate information about your blood group, your eligibility to donate and your location.`,
    ],
  },
  {
    title: "What the app does",
    body: [
      `${APP_NAME} helps donors and people who need blood find each other, and helps you contact blood banks, hospitals and ambulance services listed in the app.`,
      "The app does not carry out medical screening. The place that collects the blood is responsible for all clinical checks.",
    ],
  },
  {
    title: "Who can donate",
    body: [
      "Donors must be between 18 and 65 years old and meet the requirements of the place where they donate.",
      "After a completed donation the app marks the donor as resting until they can donate again.",
    ],
  },
  {
    title: "Requests and commitments",
    body: [
      "Send a request only for a real need. Once an arrangement is confirmed, donor and seeker should keep to it, or cancel it in the app as early as possible.",
      "The app limits how many donors you can ask in an hour. If someone repeatedly doesn’t respond when our team follows up on a problem, their use of requests can be restricted for a time.",
    ],
  },
  {
    title: "Money",
    body: [
      "Blood may not be bought or sold through the app. A donor can say that they need help with travel costs, and this is shown before you ask them.",
      "The app does not take, hold or pass on any payment. Demanding money for blood can lead to a permanent ban from donating through the app.",
    ],
  },
  {
    title: "How to behave",
    body: [
      "No harassment, false requests, spam, or misuse of information you see in the app. Use Chat and calls only to arrange the donation or service.",
      "You can block a donor or seeker and report their messages. Our team can warn, mute, restrict or ban an account that breaks these terms.",
    ],
  },
  {
    title: "Blood banks, hospitals and ambulances",
    body: [
      "These organizations apply to be listed, and our team checks their licence before they appear. They are responsible for their own services, for the availability they show, and for how they treat patients.",
    ],
  },
  {
    title: "Reviews",
    body: [
      "Each account can post one review of the app and can edit or delete it. Reviews are public and show your name. Our team can approve, decline or reply to a review, and can remove private details such as a phone number from it.",
    ],
  },
  {
    title: "Your account",
    body: [
      "You can delete your account in Account settings. Deletion has to wait while you are committed to a blood request, while your patient is in an ambulance, or while you are driving an ambulance trip. The Privacy Policy explains what is removed and what stays.",
    ],
  },
  {
    title: "Limits of the service",
    body: [
      `${APP_NAME} cannot guarantee that a donor, blood, a bed or an ambulance will be available, how quickly someone will answer, or the outcome of a donation. It does not replace professional medical services or emergency care.`,
    ],
  },
  {
    title: "Changes to these terms",
    body: [
      "We may update these terms. The date at the top of this page then changes, and continuing to use the app means that you accept the update.",
    ],
  },
];

const privacyEn: LegalSection[] = [
  {
    title: "What we collect",
    body: [
      "Your account: name, email address or phone number, password if you set one, your Google account ID if you sign in with Google, and a profile photo if you add one.",
      "If you register as a donor: age, gender, blood group, mobile number, city and province, your position if you allow it, and your donations.",
      "What you enter in a request or address: blood group, place, contact name and phone number. For a hospital or ambulance this can include the patient’s name, age and condition.",
      "What you send: chat messages, photos and places, reviews, and messages to our team. For calls we keep who called whom, when, and for how long. Calls are not recorded.",
      "From your phone: the code used to send you notifications, app language, when you were last online, and the internet address and type of device you sign in with.",
    ],
  },
  {
    title: "How we use it",
    body: [
      "To show donors to people who need them, to deliver requests, chats, calls and notifications, to keep accounts safe, to deal with reports, and to answer you.",
    ],
  },
  {
    title: "What other users see",
    body: [
      "People looking for blood can see a donor’s name, photo, blood group, city, availability, ratings, number of donations, and whether they are online. They see a distance, never the donor’s exact position. In Privacy & data a donor can show a range instead, or hide from search.",
      "Phone numbers are never shown to other donors or seekers. They talk through Chat and calls in the app.",
      "A donor you ask sees your name, city and request. They see your full address only after you confirm the arrangement.",
      "Whoever scans the QR code on a Donor Card can see the donor’s name, blood group, city, number of donations and last donation date.",
    ],
  },
  {
    title: "Blood banks, hospitals and ambulances",
    body: [
      "When you send one of them a request, its staff see what you entered, including the contact phone number, patient details and pickup address. During an ambulance trip you can see where the ambulance is. That position is removed when the trip ends.",
    ],
  },
  {
    title: "What our team sees",
    body: [
      "Authorized members of our team can see accounts, requests, support messages and reports. Chat messages between donors and seekers can be checked automatically for things such as phone numbers, links and requests for money.",
      "Our team opens a private chat between a donor and a seeker only if it was reported or flagged, or for a written reason, and each time is recorded.",
    ],
  },
  {
    title: "Location",
    body: [
      "The app asks for your location only while you use it, to find donors and services near you or to fill in an address. You can say no and choose a city instead. We don’t keep a history of where you have been.",
      "If you share your live location in a chat, the other person sees it until the time you chose ends or you stop it.",
    ],
  },
  {
    title: "Services we rely on",
    body: [
      "Other companies process some data so that the app can work: Google for sign-in, maps and notifications, Apple and Expo for notifications, Cloudinary for storing photos and documents, and providers of email, SMS, hosting and call connections.",
      "We never sell personal data. The app has no advertising.",
    ],
  },
  {
    title: "Security",
    body: [
      "The connection between the app and our server is encrypted, and passwords are stored in a form that nobody can read. No system is completely secure, so please tell us if you notice something wrong.",
    ],
  },
  {
    title: "Your choices",
    body: [
      "You can change your details, your visibility, notifications and message previews, and block people, at any time.",
      "For a copy of your data, open Privacy & data and choose Download my data. This takes you to our team, who will answer by email.",
    ],
  },
  {
    title: "Deleting your account",
    body: [
      "You can delete your account in Account settings. It has to wait while you are committed to a blood request, while your patient is in an ambulance, or while you are driving an ambulance trip.",
      "Your account, donor profile, profile photo, saved addresses, notifications and support chats are deleted, and your open requests, calls and sign-ins end on every device. Your name, phone number, address and notes are removed from requests you shared with others.",
      "Messages and photos you sent stay with the people you sent them to, under the name “Deleted account”. In your messages, the phone numbers and email address of your account are hidden, and places you shared are removed. Anything else you wrote about yourself stays. A review you posted also stays, without your name.",
      "Blood banks, hospitals and ambulance services keep what was asked for, when, and what they did. A hospital or ambulance service that treated or carried another patient for you also keeps that patient’s name. If your organization was approved, its registration stays.",
      "Our team keeps reports, problem reports about a request, safety records and the record of its own actions. Emails we sent you leave a delivery record that is deleted after 60 days.",
    ],
  },
  {
    title: "Changes and questions",
    body: [
      "If this policy changes, the date at the top of this page changes too. For questions, use Contact us in the app.",
    ],
  },
];

const termsUr: LegalSection[] = [
  {
    title: "ان شرائط کو قبول کرنا",
    body: [
      `اکاؤنٹ بنا کر آپ اتفاق کرتے ہیں کہ ${APP_NAME} کو نیک نیتی سے استعمال کریں گے اور اپنے بلڈ گروپ، عطیہ دینے کی اہلیت اور مقام کے بارے میں درست معلومات دیں گے۔`,
    ],
  },
  {
    title: "ایپ کیا کرتی ہے",
    body: [
      `${APP_NAME} عطیہ دہندگان اور خون کے ضرورت مند افراد کو ایک دوسرے سے ملنے میں مدد دیتی ہے، اور ایپ میں درج بلڈ بینکوں، ہسپتالوں اور ایمبولینس سروسز سے رابطے میں بھی۔`,
      "ایپ طبی جانچ نہیں کرتی۔ تمام طبی جانچ اس ادارے کی ذمہ داری ہے جہاں خون لیا جاتا ہے۔",
    ],
  },
  {
    title: "کون عطیہ دے سکتا ہے",
    body: [
      "عطیہ دہندہ کی عمر 18 سے 65 سال کے درمیان ہونی چاہیے اور وہ اس ادارے کی شرائط پر پورا اترتا ہو جہاں عطیہ دیا جائے۔",
      "عطیہ مکمل ہونے کے بعد ایپ عطیہ دہندہ کو اس وقت تک آرام پر دکھاتی ہے جب تک وہ دوبارہ عطیہ نہ دے سکے۔",
    ],
  },
  {
    title: "درخواستیں اور وعدے",
    body: [
      "درخواست صرف حقیقی ضرورت کے لیے بھیجیں۔ انتظام کی تصدیق ہو جائے تو عطیہ دہندہ اور درخواست گزار دونوں اس پر قائم رہیں، یا جتنی جلد ہو سکے اسے ایپ میں منسوخ کریں۔",
      "ایک گھنٹے میں کتنے عطیہ دہندگان سے درخواست کی جا سکتی ہے، ایپ اس کی حد رکھتی ہے۔ اگر کوئی کسی مسئلے پر ہماری ٹیم کے بار بار رابطے کا جواب نہ دے تو اس کی درخواستیں کچھ عرصے کے لیے محدود کی جا سکتی ہیں۔",
    ],
  },
  {
    title: "رقم",
    body: [
      "ایپ کے ذریعے خون خریدا یا بیچا نہیں جا سکتا۔ عطیہ دہندہ بتا سکتا ہے کہ اسے سفری خرچ میں مدد چاہیے، اور یہ بات درخواست بھیجنے سے پہلے دکھائی جاتی ہے۔",
      "ایپ کوئی رقم نہ لیتی ہے، نہ رکھتی ہے، نہ آگے پہنچاتی ہے۔ خون کے بدلے رقم کا مطالبہ کرنے پر ایپ کے ذریعے عطیہ دینے پر مستقل پابندی لگ سکتی ہے۔",
    ],
  },
  {
    title: "رویہ",
    body: [
      "ہراساں کرنا، جھوٹی درخواستیں، سپیم، یا ایپ میں نظر آنے والی معلومات کا غلط استعمال منع ہے۔ چیٹ اور کال صرف عطیہ یا سروس کا انتظام کرنے کے لیے استعمال کریں۔",
      "آپ کسی عطیہ دہندہ یا درخواست گزار کو بلاک کر سکتے ہیں اور اس کے پیغامات رپورٹ کر سکتے ہیں۔ ان شرائط کی خلاف ورزی پر ہماری ٹیم اکاؤنٹ کو تنبیہ دے سکتی ہے، اس کی چیٹ بند کر سکتی ہے، اسے محدود کر سکتی ہے یا اس پر پابندی لگا سکتی ہے۔",
    ],
  },
  {
    title: "بلڈ بینک، ہسپتال اور ایمبولینس",
    body: [
      "یہ ادارے فہرست میں شامل ہونے کی درخواست دیتے ہیں، اور ہماری ٹیم انہیں دکھانے سے پہلے ان کا لائسنس جانچتی ہے۔ اپنی خدمات، دکھائی گئی دستیابی اور مریضوں سے سلوک کے ذمہ دار وہ خود ہیں۔",
    ],
  },
  {
    title: "جائزے",
    body: [
      "ہر اکاؤنٹ ایپ کا ایک جائزہ پوسٹ کر سکتا ہے اور اس میں ترمیم یا اسے حذف کر سکتا ہے۔ جائزے سب کو نظر آتے ہیں اور ان پر آپ کا نام ہوتا ہے۔ ہماری ٹیم جائزہ منظور یا مسترد کر سکتی ہے، جواب دے سکتی ہے، اور اس سے فون نمبر جیسی نجی معلومات ہٹا سکتی ہے۔",
    ],
  },
  {
    title: "آپ کا اکاؤنٹ",
    body: [
      "آپ اکاؤنٹ کی ترتیبات میں اپنا اکاؤنٹ حذف کر سکتے ہیں۔ جب تک آپ خون کی کسی درخواست کے پابند ہوں، آپ کا مریض ایمبولینس میں ہو، یا آپ ایمبولینس چلا رہے ہوں، حذف کرنے کے لیے انتظار کرنا ہوگا۔ کیا ہٹتا ہے اور کیا رہتا ہے، یہ پرائیویسی پالیسی میں درج ہے۔",
    ],
  },
  {
    title: "سروس کی حدود",
    body: [
      `${APP_NAME} اس بات کی ضمانت نہیں دے سکتی کہ عطیہ دہندہ، خون، بستر یا ایمبولینس دستیاب ہوگی، کوئی کتنی جلدی جواب دے گا، یا عطیے کا نتیجہ کیا ہوگا۔ یہ پیشہ ورانہ طبی خدمات یا ہنگامی علاج کا متبادل نہیں۔`,
    ],
  },
  {
    title: "ان شرائط میں تبدیلی",
    body: [
      "ہم ان شرائط کو اپ ڈیٹ کر سکتے ہیں۔ تب اس صفحے کے اوپر درج تاریخ بدل جاتی ہے، اور ایپ کا استعمال جاری رکھنے کا مطلب ہے کہ آپ تبدیلی قبول کرتے ہیں۔",
    ],
  },
];

const privacyUr: LegalSection[] = [
  {
    title: "ہم کیا معلومات لیتے ہیں",
    body: [
      "آپ کا اکاؤنٹ: نام، ای میل یا فون نمبر، پاس ورڈ اگر آپ رکھیں، گوگل سے سائن ان کرنے پر آپ کی گوگل اکاؤنٹ آئی ڈی، اور پروفائل تصویر اگر آپ لگائیں۔",
      "عطیہ دہندہ کے طور پر اندراج پر: عمر، جنس، بلڈ گروپ، موبائل نمبر، شہر اور صوبہ، اجازت دینے پر آپ کا مقام، اور آپ کے عطیات۔",
      "درخواست یا پتے میں آپ جو لکھیں: بلڈ گروپ، جگہ، رابطے کا نام اور فون نمبر۔ ہسپتال یا ایمبولینس کے لیے اس میں مریض کا نام، عمر اور کیفیت بھی ہو سکتی ہے۔",
      "آپ جو بھیجیں: چیٹ پیغامات، تصاویر اور مقامات، جائزے، اور ہماری ٹیم کو پیغامات۔ کال کے بارے میں ہم رکھتے ہیں کہ کس نے کس کو، کب اور کتنی دیر کال کی۔ کال ریکارڈ نہیں ہوتی۔",
      "آپ کے فون سے: اطلاعات بھیجنے کا کوڈ، ایپ کی زبان، آپ آخری بار کب آن لائن تھے، اور جس ڈیوائس سے آپ سائن ان کریں اس کی قسم اور انٹرنیٹ ایڈریس۔",
    ],
  },
  {
    title: "ہم اسے کیسے استعمال کرتے ہیں",
    body: [
      "ضرورت مندوں کو عطیہ دہندگان دکھانے، درخواستیں، چیٹ، کال اور اطلاعات پہنچانے، اکاؤنٹس محفوظ رکھنے، رپورٹس پر کارروائی کرنے اور آپ کو جواب دینے کے لیے۔",
    ],
  },
  {
    title: "دوسرے صارفین کیا دیکھتے ہیں",
    body: [
      "خون تلاش کرنے والے عطیہ دہندہ کا نام، تصویر، بلڈ گروپ، شہر، دستیابی، ریٹنگ، عطیات کی تعداد، اور یہ کہ وہ آن لائن ہے یا نہیں دیکھ سکتے ہیں۔ انہیں فاصلہ نظر آتا ہے، عطیہ دہندہ کا عین مقام کبھی نہیں۔ عطیہ دہندہ پرائیویسی اور ڈیٹا میں اندازاً فاصلہ دکھا سکتا ہے یا تلاش سے چھپ سکتا ہے۔",
      "فون نمبر کبھی دوسرے عطیہ دہندگان یا درخواست گزاروں کو نہیں دکھائے جاتے۔ وہ ایپ میں چیٹ اور کال سے بات کرتے ہیں۔",
      "جس عطیہ دہندہ سے آپ درخواست کریں اسے آپ کا نام، شہر اور درخواست نظر آتی ہے۔ آپ کا مکمل پتہ اسے صرف تب نظر آتا ہے جب آپ انتظام کی تصدیق کریں۔",
      "ڈونر کارڈ کا QR کوڈ اسکین کرنے والا عطیہ دہندہ کا نام، بلڈ گروپ، شہر، عطیات کی تعداد اور آخری عطیے کی تاریخ دیکھ سکتا ہے۔",
    ],
  },
  {
    title: "بلڈ بینک، ہسپتال اور ایمبولینس",
    body: [
      "جب آپ ان میں سے کسی کو درخواست بھیجیں تو اس کا عملہ وہ سب دیکھتا ہے جو آپ نے لکھا، بشمول رابطہ نمبر، مریض کی تفصیلات اور مریض کو لینے کا پتہ۔ ایمبولینس کے سفر کے دوران آپ دیکھ سکتے ہیں کہ ایمبولینس کہاں ہے۔ سفر ختم ہونے پر یہ مقام ہٹا دیا جاتا ہے۔",
    ],
  },
  {
    title: "ہماری ٹیم کیا دیکھتی ہے",
    body: [
      "ہماری ٹیم کے مجاز افراد اکاؤنٹس، درخواستیں، سپورٹ کے پیغامات اور رپورٹس دیکھ سکتے ہیں۔ عطیہ دہندہ اور درخواست گزار کے چیٹ پیغامات میں فون نمبر، لنک اور رقم کے مطالبے جیسی چیزیں خودکار طور پر جانچی جا سکتی ہیں۔",
      "ہماری ٹیم عطیہ دہندہ اور درخواست گزار کی نجی چیٹ صرف اس وقت کھولتی ہے جب وہ رپورٹ یا نشان زد ہوئی ہو، یا وجہ لکھ کر، اور ہر بار اس کا ریکارڈ رکھا جاتا ہے۔",
    ],
  },
  {
    title: "مقام",
    body: [
      "ایپ آپ کا مقام صرف استعمال کے دوران مانگتی ہے، تاکہ قریبی عطیہ دہندگان اور خدمات مل سکیں یا پتہ بھرا جا سکے۔ آپ انکار کر کے شہر خود چن سکتے ہیں۔ آپ کہاں کہاں گئے، ہم اس کی تاریخ نہیں رکھتے۔",
      "اگر آپ چیٹ میں اپنا لائیو مقام شیئر کریں تو دوسرا شخص اسے آپ کے چنے ہوئے وقت کے ختم ہونے یا آپ کے روکنے تک دیکھتا ہے۔",
    ],
  },
  {
    title: "وہ خدمات جن پر ہم انحصار کرتے ہیں",
    body: [
      "ایپ چلانے کے لیے کچھ ڈیٹا دوسری کمپنیاں پروسیس کرتی ہیں: سائن ان، نقشوں اور اطلاعات کے لیے گوگل، اطلاعات کے لیے ایپل اور Expo، تصاویر اور دستاویزات محفوظ کرنے کے لیے Cloudinary، اور ای میل، ایس ایم ایس، ہوسٹنگ اور کال ملانے کی خدمات دینے والے ادارے۔",
      "ہم ذاتی ڈیٹا کبھی فروخت نہیں کرتے۔ ایپ میں اشتہارات نہیں ہیں۔",
    ],
  },
  {
    title: "حفاظت",
    body: [
      "ایپ اور ہمارے سرور کے درمیان رابطہ انکرپٹڈ ہے، اور پاس ورڈ ایسی شکل میں رکھے جاتے ہیں جسے کوئی پڑھ نہیں سکتا۔ کوئی نظام مکمل طور پر محفوظ نہیں ہوتا، اس لیے کچھ غلط نظر آئے تو ہمیں بتائیں۔",
    ],
  },
  {
    title: "آپ کے اختیارات",
    body: [
      "آپ کسی بھی وقت اپنی تفصیلات، نظر آنے کی ترتیب، اطلاعات اور پیغام کی جھلک بدل سکتے ہیں اور لوگوں کو بلاک کر سکتے ہیں۔",
      "اپنے ڈیٹا کی کاپی کے لیے پرائیویسی اور ڈیٹا کھولیں اور «میرا ڈیٹا ڈاؤن لوڈ کریں» چنیں۔ یہ آپ کو ہماری ٹیم تک لے جاتا ہے جو ای میل سے جواب دے گی۔",
    ],
  },
  {
    title: "اکاؤنٹ حذف کرنا",
    body: [
      "آپ اکاؤنٹ کی ترتیبات میں اپنا اکاؤنٹ حذف کر سکتے ہیں۔ جب تک آپ خون کی کسی درخواست کے پابند ہوں، آپ کا مریض ایمبولینس میں ہو، یا آپ ایمبولینس چلا رہے ہوں، اس کے لیے انتظار کرنا ہوگا۔",
      "آپ کا اکاؤنٹ، عطیہ دہندہ پروفائل، پروفائل تصویر، محفوظ پتے، اطلاعات اور سپورٹ چیٹس حذف ہو جاتی ہیں، اور آپ کی کھلی درخواستیں، کالیں اور سائن ان ہر ڈیوائس پر ختم ہو جاتے ہیں۔ دوسروں کے ساتھ مشترک درخواستوں سے آپ کا نام، فون نمبر، پتہ اور نوٹس ہٹا دیے جاتے ہیں۔",
      "آپ کے بھیجے ہوئے پیغامات اور تصاویر ان لوگوں کے پاس «حذف شدہ اکاؤنٹ» کے نام سے رہتی ہیں جنہیں آپ نے بھیجی تھیں۔ آپ کے پیغامات میں آپ کے اکاؤنٹ کے فون نمبر اور ای میل چھپا دیے جاتے ہیں اور شیئر کی ہوئی جگہیں ہٹا دی جاتی ہیں۔ آپ نے اپنے بارے میں جو کچھ اور لکھا ہو وہ رہتا ہے۔ آپ کا پوسٹ کیا ہوا جائزہ بھی آپ کے نام کے بغیر رہتا ہے۔",
      "بلڈ بینک، ہسپتال اور ایمبولینس سروسز یہ ریکارڈ رکھتی ہیں کہ کیا مانگا گیا، کب، اور انہوں نے کیا کیا۔ جس ہسپتال یا ایمبولینس سروس نے آپ کے کہنے پر کسی اور مریض کا علاج کیا یا اسے پہنچایا ہو، وہ اس مریض کا نام بھی رکھتی ہے۔ اگر آپ کا ادارہ منظور ہو چکا تھا تو اس کی رجسٹریشن رہتی ہے۔",
      "ہماری ٹیم رپورٹس، کسی درخواست کے بارے میں مسئلے کی رپورٹس، حفاظتی ریکارڈ اور اپنے اقدامات کا ریکارڈ رکھتی ہے۔ ہماری بھیجی ہوئی ای میلز کی ترسیل کا ریکارڈ 60 دن بعد حذف ہو جاتا ہے۔",
    ],
  },
  {
    title: "تبدیلیاں اور سوالات",
    body: [
      "یہ پالیسی بدلے تو اس صفحے کے اوپر درج تاریخ بھی بدل جاتی ہے۔ سوالات کے لیے ایپ میں ہم سے رابطہ کریں کھولیں۔",
    ],
  },
];

export const LEGAL_TEXT: Record<LegalKind, Record<"en" | "ur", LegalSection[]>> = {
  terms: { en: termsEn, ur: termsUr },
  privacy: { en: privacyEn, ur: privacyUr },
};

/**
 * Text published from Admin is one block. Numbered headings on their own line ("1. Title")
 * become sections; anything else is shown as it was written.
 */
export function sectionsOf(text: string): LegalSection[] {
  const heading = /^\s*0?(\d{1,2})\s*[.)·:\-–]\s*(\S.{1,70})$/;
  const out: LegalSection[] = [];
  for (const line of text.replace(/\r/g, "").split("\n")) {
    const m = line.match(heading);
    if (m && !/[.!?]$/.test(m[2].trim())) out.push({ title: m[2].trim(), body: [] });
    else if (line.trim()) {
      if (!out.length) out.push({ title: "", body: [] });
      out[out.length - 1].body.push(line.trim());
    }
  }
  return out;
}

export type PublishedPage = { contentEn?: string; contentUr?: string; updatedAt?: string } | null;

/** What to show: the text published from Admin when there is one, else the text above. */
export function legalDocument(kind: LegalKind, language: "en" | "ur", page: PublishedPage) {
  const en = page?.contentEn?.trim();
  const ur = page?.contentUr?.trim();
  if (!en) return { sections: LEGAL_TEXT[kind][language], language, updated: LEGAL_UPDATED };
  const translated = language === "ur" && !!ur;
  return { sections: sectionsOf(translated ? ur! : en), language: translated ? ("ur" as const) : ("en" as const), updated: page?.updatedAt ?? null };
}
