# Official Blinko, rebranded as Pidz. To upgrade, change the tag and rebuild.
FROM blinkospace/blinko:1.8.9
COPY brand /brand
RUN node /brand/patch.js && rm -rf /brand
