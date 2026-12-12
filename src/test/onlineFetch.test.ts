import * as assert from "assert";
import * as zlib from "zlib";
import { decodeBody } from "../services/OnlineFetch";

suite("Online response decoding", () => {
    const text = "x".repeat(10_000);

    test("unpacks gzip and deflate bodies", () => {
        assert.strictEqual(decodeBody(zlib.gzipSync(text), "gzip").toString("utf8"), text);
        assert.strictEqual(decodeBody(zlib.deflateSync(text), "Deflate").toString("utf8"), text);
        assert.strictEqual(decodeBody(Buffer.from(text), "").toString("utf8"), text);
    });

    test("stops when the unpacked body is larger than the limit", () => {
        // 10 000 bytes pack into a few dozen, so the packed size alone looks harmless.
        const packed = zlib.gzipSync(text);
        assert.ok(packed.length < 1000);
        assert.throws(() => decodeBody(packed, "gzip", 1000), RangeError);
        assert.throws(() => decodeBody(zlib.deflateSync(text), "deflate", 1000), RangeError);
    });
});
