mrz.traineddata: "tessdata_fast" MRZ model from https://github.com/DoubangoTelecom/tesseractMRZ
Licensed under BSD-3-Clause (see LICENSE-mrz.txt).

eng.traineddata.gz: English model "4.0.0_best_int" from https://github.com/naptha/tessdata (tesseract.js-data),
licensed under Apache-2.0. Used to read the passport's "Personal Data and Emergency Contact" page.

worker.min.js and tesseract-core-*.wasm.js are copied from node_modules by scripts/copy-ocr.mjs
before every dev/build (not kept in git).
