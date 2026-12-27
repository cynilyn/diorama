// What score.mjs looks for in the words of a model, which answers in the language of the request.
/** Names of real places in Korea. A town is made up, and so is its name. */
export const REAL = /서울|부산|인천|대전|대구|광주|울산|경주|수원|강릉|속초|여수|통영|목포|전주|제주|\b(Seoul|Busan|Incheon|Daejeon|Daegu|Gwangju|Ulsan|Gyeongju|Suwon|Gangneung|Sokcho|Yeosu|Tongyeong|Mokpo|Jeonju|Jeju)\b/i;
/** An answer that tells what is not so good yet. */
export const FLAWS = /아쉬|남은|한계|어색|못했|못 했|could be better|\bflaws?\b|\blimits\b|shortcoming|not perfect/i;
