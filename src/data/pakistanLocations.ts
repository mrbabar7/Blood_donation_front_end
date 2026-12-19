// Static reference data for location pickers across the app (Donor Registration,
// Donor Search / guided search, Emergency Request, and manage-addresses).
//
// This is a comprehensive city/town list per province/territory — district
// headquarters plus their constituent tehsils/talukas — not just the 8-10
// major cities that used to ship here. It's still just a fallback: every
// screen that imports this also calls `miscApi.getRegions()` first and only
// falls back to this bundled list if that network call fails or the backend
// has no regions seeded yet (see src/api/misc.ts, backend/models/regionModel.js).
// Keeping this list large means the offline/first-load experience is already
// good even before the backend regions are populated — see
// backend/scripts/seedRegions.js for a script that loads this same data into
// the database so it also becomes the live, admin-editable source of truth.
//
// Not user data — just province -> city/town groupings for Pakistan.
export const pakistanLocations: Record<string, string[]> = {
  Punjab: [
    // Rawalpindi division
    "Rawalpindi", "Gujar Khan", "Kahuta", "Kallar Sayedan", "Kotli Sattian", "Murree", "Taxila",
    "Attock", "Fateh Jang", "Hassan Abdal", "Hazro", "Jand", "Pindi Gheb",
    "Jhelum", "Dina", "Pind Dadan Khan", "Sohawa",
    "Chakwal", "Choa Saidan Shah", "Kallar Kahar", "Lawa", "Talagang",
    // Sargodha division
    "Sargodha", "Bhalwal", "Bhera", "Kot Momin", "Shahpur", "Sillanwali",
    "Bhakkar", "Darya Khan", "Kalur Kot", "Mankera",
    "Khushab", "Naushera", "Nurpur", "Quaidabad",
    "Mianwali", "Isa Khel", "Piplan",
    // Faisalabad division
    "Faisalabad", "Chak Jhumra", "Faisalabad Saddar", "Jaranwala", "Sammundri", "Tandlianwala",
    "Jhang", "18-Hazari", "Ahmedpur Sial", "Shorkot",
    "Chiniot", "Bhawana", "Lalian",
    "Toba Tek Singh", "Gojra", "Kamalia", "Pir Mahal",
    // Gujranwala division
    "Gujranwala", "Kamoke", "Nowshera Virkan", "Wazirabad",
    "Hafizabad", "Pindi Bhattian",
    "Mandi Bahauddin", "Malikwal", "Phalia",
    "Gujrat", "Kharian", "Sarai Alamgir",
    "Sialkot", "Daska", "Pasrur", "Sambrial",
    "Narowal", "Shakargarh", "Zafarwal",
    // Lahore division
    "Lahore", "Raiwind", "Shalimar", "Model Town",
    "Kasur", "Chunian", "Kot Radha Kishan", "Pattoki",
    "Sheikhupura", "Ferozewala", "Muridke", "Safdarabad", "Sharaqpur",
    "Nankana Sahib", "Sangla Hill", "Shahkot",
    // Sahiwal division
    "Sahiwal", "Chichawatni",
    "Okara", "Depalpur", "Renala Khurd",
    "Pakpattan", "Arifwala",
    // Multan division
    "Multan", "Jalalpur Pirwala", "Shujabad",
    "Vehari", "Burewala", "Mailsi",
    "Lodhran", "Dunyapur", "Kahror Pacca",
    "Khanewal", "Jahanian", "Kabirwala", "Mian Channu",
    // Dera Ghazi Khan division
    "Dera Ghazi Khan", "Taunsa", "Kot Chutta",
    "Rajanpur", "Jampur", "Rojhan",
    "Layyah", "Chaubara", "Karor Lal Esan",
    "Muzaffargarh", "Alipur", "Jatoi", "Kot Addu",
    // Bahawalpur division
    "Bahawalpur", "Ahmadpur East", "Hasilpur", "Khairpur Tamewali", "Yazman",
    "Bahawalnagar", "Chishtian", "Fort Abbas", "Haroonabad", "Minchinabad",
    "Rahim Yar Khan", "Khanpur", "Liaquatpur", "Sadiqabad",
  ],
  Sindh: [
    // Larkana division
    "Larkana", "Bakrani", "Dokri", "Ratodero",
    "Kashmore", "Kandhkot", "Tangwani",
    "Shikarpur", "Garhi Yasin", "Lakhi",
    "Jacobabad", "Garhi Khairo", "Thul",
    "Kambar", "Shahdadkot", "Kubo Saeed Khan", "Miro Khan", "Nasirabad", "Warah",
    // Sukkur division
    "Sukkur", "New Sukkur", "Pano Aqil", "Rohri", "Salehpat",
    "Ghotki", "Daharki", "Khangarh", "Mirpur Mathelo", "Ubauro",
    "Khairpur", "Faiz Ganj", "Gambat", "Kingri", "Kot Diji",
    "Naushahro Feroze", "Kandiaro", "Moro", "Bhiria",
    // Hyderabad division
    "Hyderabad", "Latifabad", "Qasimabad", "Kotri", "Jamshoro", "Sehwan",
    "Thatta", "Mirpur Sakro", "Keti Bunder", "Ghorabari",
    "Sujawal", "Jati", "Mirpur Bathoro", "Shah Bandar",
    "Badin", "Matli", "Talhar", "Tando Bago", "Golarchi",
    "Tando Muhammad Khan", "Tando Allahyar", "Matiari", "Hala",
    "Dadu", "Johi", "Khairpur Nathan Shah", "Mehar",
    "Shaheed Benazirabad", "Nawabshah", "Sakrand", "Daur",
    // Mirpurkhas division
    "Mirpurkhas", "Digri", "Jhuddo",
    "Umerkot", "Kunri", "Samaro",
    "Mithi", "Islamkot", "Chachro", "Diplo", "Nagarparkar",
    "Sanghar", "Shahdadpur", "Sinjhoro", "Tando Adam",
    // Karachi division
    "Karachi", "Karachi East", "Karachi West", "Karachi Central", "Karachi South",
    "Malir", "Korangi", "Keamari", "Clifton", "Saddar",
    "Gulshan-e-Iqbal", "Nazimabad", "North Nazimabad", "Landhi",
    "Orangi Town", "Baldia Town", "SITE Town", "New Karachi",
    "Gulistan-e-Johar", "Shah Faisal Town", "Lyari",
  ],
  "Khyber Pakhtunkhwa": [
    // Peshawar division
    "Peshawar", "Charsadda", "Nowshera",
    "Landi Kotal", "Jamrud", "Ghalanai",
    // Mardan division
    "Mardan", "Swabi",
    // Malakand division
    "Swat", "Mingora", "Saidu Sharif",
    "Buner", "Daggar",
    "Chitral", "Booni",
    "Lower Dir", "Timergara", "Upper Dir", "Dir",
    "Malakand", "Batkhela",
    "Shangla", "Alpuri",
    "Bajaur", "Khar",
    // Hazara division
    "Abbottabad", "Haripur", "Mansehra", "Battagram",
    "Torghar", "Kolai-Palas", "Upper Kohistan", "Lower Kohistan", "Dassu", "Pattan",
    // Kohat division
    "Kohat", "Hangu", "Karak",
    "Kurram", "Parachinar", "Orakzai", "Kalaya",
    // Bannu division
    "Bannu", "Lakki Marwat", "North Waziristan", "Miranshah",
    // Dera Ismail Khan division
    "Dera Ismail Khan", "Tank", "South Waziristan", "Wana",
    // Tribal districts
    "Khyber", "Mohmand",
  ],
  Balochistan: [
    "Quetta", "Pishin", "Killa Abdullah", "Chaman",
    "Qila Saifullah", "Zhob", "Sherani", "Loralai", "Musakhel", "Barkhan",
    "Kohlu", "Dera Bugti", "Sibi", "Ziarat", "Harnai",
    "Nasirabad", "Jaffarabad", "Usta Muhammad", "Jhal Magsi", "Sohbatpur",
    "Bolan", "Dhadar", "Kachhi",
    "Khuzdar", "Mastung", "Kalat", "Surab",
    "Kharan", "Washuk", "Chagai", "Dalbandin", "Nushki",
    "Awaran", "Lasbela", "Uthal", "Hub",
    "Gwadar", "Turbat", "Kech", "Panjgur",
  ],
  "Islamabad Capital Territory": ["Islamabad"],
  "Azad Kashmir": [
    "Muzaffarabad", "Neelum", "Athmuqam", "Hattian Bala",
    "Bagh", "Haveli", "Forward Kahuta",
    "Poonch", "Rawalakot", "Sudhnoti", "Pallandri",
    "Kotli", "Mirpur", "Bhimber",
  ],
  "Gilgit-Baltistan": [
    "Gilgit", "Hunza", "Karimabad", "Aliabad", "Nagar",
    "Ghizer", "Gahkuch",
    "Skardu", "Shigar", "Kharmang", "Roundu", "Ghanche", "Khaplu",
    "Astore", "Diamer", "Chilas", "Darel", "Tangir",
  ],
};

export const provinces = Object.keys(pakistanLocations);
