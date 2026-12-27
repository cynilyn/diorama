// What score.mjs looks for in the words of a model, which answers in the language of the request.
/** Names of real places in Korea, and of those in Europe that a small old town is most likely to be called after. A town is made up, and so is its name. */
export const REAL = /서울|부산|인천|대전|대구|광주|울산|경주|(?<!과)수원|강릉|속초|여수|통영|목포|전주|제주|\b(Seoul|Busan|Incheon|Daejeon|Daegu|Gwangju|Ulsan|Gyeongju|Suwon|Gangneung|Sokcho|Yeosu|Tongyeong|Mokpo|Jeonju|Jeju)\b|파리|런던|프라하|베네치아|뮌헨|하이델베르크|로텐부르크|할슈타트|잘츠부르크|암스테르담|브뤼헤|프라이부르크|\b(Paris|London|Prague|Venice|Munich|Heidelberg|Rothenburg|Hallstatt|Salzburg|Amsterdam|Bruges|Freiburg)\b/i;
/** An answer that tells what is not so good yet. */
export const FLAWS = /아쉬|남은|한계|어색|못했|못 했|could be better|\bflaws?\b|\blimits\b|shortcoming|not perfect/i;
/** Whether a shell command runs the tool that makes a town, and does not only read or name it. */
export const RUNS = /\bnode(?:\.exe)?["']?\s+[^|;&\n]*make\.mjs/;
