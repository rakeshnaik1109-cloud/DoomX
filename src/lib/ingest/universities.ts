/**
 * Universities whose professors are looked up one by one in the ORCID registry,
 * in this order. Names are as ORCID members write them.
 */
export const JAPANESE_UNIVERSITIES = [
  "University of Tokyo", "Kyoto University", "Osaka University", "Tohoku University",
  "Nagoya University", "Kyushu University", "Hokkaido University", "Institute of Science Tokyo",
  "Tokyo Institute of Technology", "University of Tsukuba", "Hiroshima University", "Kobe University",
  "Keio University", "Waseda University", "Okinawa Institute of Science and Technology",
  "Chiba University", "Okayama University", "Kanazawa University", "Kumamoto University",
  "Tokyo Metropolitan University", "Osaka Metropolitan University", "Tokyo University of Science",
  "Nara Institute of Science and Technology", "Japan Advanced Institute of Science and Technology",
  "Tokyo University of Agriculture and Technology", "University of Electro-Communications",
  "Nagoya Institute of Technology", "Kyoto Institute of Technology", "Kyushu Institute of Technology",
  "Toyohashi University of Technology", "Nagaoka University of Technology", "Yokohama National University",
  "Yokohama City University", "Niigata University", "Shinshu University", "Ehime University",
  "Gifu University", "Mie University", "Shizuoka University", "Saitama University", "Ibaraki University",
  "Utsunomiya University", "Gunma University", "Yamagata University", "Iwate University",
  "Hirosaki University", "Akita University", "University of Toyama", "University of Fukui",
  "University of Yamanashi", "Tottori University", "Shimane University", "Yamaguchi University",
  "Tokushima University", "Kagawa University", "Kochi University", "Nagasaki University",
  "Kagoshima University", "University of Miyazaki", "University of the Ryukyus", "Ochanomizu University",
  "Nara Women's University", "University of Hyogo", "Ritsumeikan University", "Doshisha University",
  "Kwansei Gakuin University", "Kansai University", "Kindai University", "Meiji University",
  "Chuo University", "Hosei University", "Rikkyo University", "Aoyama Gakuin University",
  "Sophia University", "Tokai University", "Toyota Technological Institute", "University of Aizu",
  "Kochi University of Technology", "National Institute of Informatics",
  "National Institute for Materials Science", "High Energy Accelerator Research Organization",
  "National Astronomical Observatory of Japan", "Institute for Molecular Science",
];

export const WORLD_UNIVERSITIES = [
  "ETH Zurich", "University of Oxford", "Massachusetts Institute of Technology", "Princeton University",
  "Imperial College London", "National University of Singapore", "Technical University of Munich",
  "École Polytechnique Fédérale de Lausanne", "University of Melbourne", "University of Cambridge",
  "University of Toronto", "Harvard University", "Columbia University", "University College London",
  "University of Edinburgh", "University of Manchester", "University of British Columbia",
  "McGill University", "Ludwig-Maximilians-Universität München", "RWTH Aachen University",
  "Karlsruhe Institute of Technology", "University of Amsterdam", "Delft University of Technology",
  "Utrecht University", "Leiden University", "KU Leuven", "University of Copenhagen",
  "Lund University", "Uppsala University", "KTH Royal Institute of Technology", "University of Oslo",
  "University of Helsinki", "Sorbonne Université", "Université Paris-Saclay", "University of Vienna",
  "University of Barcelona", "Sapienza University of Rome", "University of Padua",
  "University of Sydney", "Monash University", "University of Queensland", "University of Auckland",
  "Seoul National University", "Korea Advanced Institute of Science and Technology",
  "National Taiwan University", "University of Hong Kong",
  "Hong Kong University of Science and Technology", "Tsinghua University", "Peking University",
  "Weizmann Institute of Science", "Tel Aviv University", "University of São Paulo",
  "University of Cape Town", "King Abdullah University of Science and Technology",
  "University of Malaya", "Chulalongkorn University",
];

/** Other names of a university, in lower case without "the", and the name used here. */
const ALIASES: Record<string, string> = {
  "university of osaka": "Osaka University",
  "osaka daigaku": "Osaka University",
  "tokyo daigaku": "University of Tokyo",
  "uiversity of tokyo": "University of Tokyo",
  "tokyo university": "University of Tokyo",
  "kyoto daigaku": "Kyoto University",
  "yokohama kokuritsu daigaku": "Yokohama National University",
  // These two became one university in October 2024.
  "tokyo institute of technology": "Institute of Science Tokyo",
  "tokyo medical and dental university": "Institute of Science Tokyo",
  "osaka city university": "Osaka Metropolitan University",
  "osaka prefecture university": "Osaka Metropolitan University",
  "okinawa institute of science and technology graduate university": "Okinawa Institute of Science and Technology",
  "okinawa institute of science and technology school corporation": "Okinawa Institute of Science and Technology",
  "tsukuba university": "University of Tsukuba",
  "university of california berkeley": "UC Berkeley",
  "university of california, berkeley": "UC Berkeley",
  "university of california san diego": "University of California, San Diego",
  "university of illinois at urbana-champaign": "University of Illinois Urbana-Champaign",
  "university of illinois urbana champaign": "University of Illinois Urbana-Champaign",
  "california institute of technology": "Caltech",
  "university of washington seattle": "University of Washington",
  "nanyang technological university": "Nanyang Technological University (NTU)",
  "australian national university": "Australian National University (ANU)",
  "korea advanced institute of science and technology": "KAIST",
  "école polytechnique fédérale de lausanne": "EPFL",
  "ecole polytechnique federale de lausanne": "EPFL",
  "swiss federal institute of technology in lausanne": "EPFL",
  "eth zürich": "ETH Zurich",
  "eth zuerich": "ETH Zurich",
  "eidgenössische technische hochschule zürich": "ETH Zurich",
  "swiss federal institute of technology zurich": "ETH Zurich",
  "swiss federal institute of technology in zurich": "ETH Zurich",
  "imperial college": "Imperial College London",
  "universität heidelberg": "Heidelberg University",
  "ruprecht-karls-universität heidelberg": "Heidelberg University",
};

/** One spelling per university: "京都大学 / Kyoto University" becomes "Kyoto University". */
export function canonicalInstitution(raw: string): string {
  let name = raw.replace(/\s+/g, " ").trim();
  if (/[\u3040-\u30ff\u3400-\u9fff]/.test(name)) {
    const latin = name.replace(/[\u3040-\u30ff\u3400-\u9fff（）]+/g, " ").replace(/^[\s/|,()-]+|[\s/|,()-]+$/g, "").replace(/\s+/g, " ");
    if (/[a-z]{4}/i.test(latin)) name = latin;
  }
  name = name.replace(/\s*[（(][A-Z][A-Za-z]{1,7}[）)]$/, "").replace(/^the\s+(?=university|institute)/i, "");
  return ALIASES[name.toLowerCase()] ?? name.replace(/^(?=[a-z])./, (c) => c.toUpperCase());
}
