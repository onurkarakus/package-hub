import * as https from "https";
import * as zlib from "zlib";
import { onlineLookupsEnabled } from "./Settings";

const MAX_BYTES = 64 * 1024 * 1024;

/**
 * The only place where PackageHub itself opens a network connection. It runs
 * only when packageHub.onlineLookups is on, and only for https URLs.
 * Uses the https module so it works on every supported editor (some ship a
 * Node.js without fetch).
 */
export async function fetchOnlineJson(url: string, timeoutMs = 20000): Promise<any> {
    return JSON.parse(await fetchOnlineText(url, timeoutMs, "application/json"));
}

/**
 * Same rules as fetchOnlineJson, for text such as a .nuspec file.
 */
export function fetchOnlineText(url: string, timeoutMs = 20000, accept = "*/*"): Promise<string> {
    if (!onlineLookupsEnabled()) {
        return Promise.reject(new Error("packageHub.onlineLookups is off."));
    }
    if (!url.startsWith("https://")) {
        return Promise.reject(new Error(`Only https is allowed: ${url}`));
    }
    return new Promise((resolve, reject) => {
        const request = https.get(url, {
            headers: { Accept: accept, "Accept-Encoding": "gzip, deflate" },
            timeout: timeoutMs,
        }, (response) => {
            const status = response.statusCode ?? 0;
            if (status < 200 || status >= 300) {
                response.resume();
                reject(new Error(`${status} ${url}`));
                return;
            }
            const chunks: Buffer[] = [];
            let size = 0;
            response.on("data", (chunk: Buffer) => {
                size += chunk.length;
                if (size > MAX_BYTES) {
                    request.destroy(new Error(`Response too large: ${url}`));
                    return;
                }
                chunks.push(chunk);
            });
            response.on("error", reject);
            response.on("end", () => {
                try {
                    const encoding = String(response.headers["content-encoding"] || "");
                    resolve(decodeBody(Buffer.concat(chunks), encoding).toString("utf8"));
                } catch (error) {
                    reject(error instanceof RangeError ? new Error(`Response too large: ${url}`) : error);
                }
            });
        });
        request.on("timeout", () => request.destroy(new Error(`Timed out: ${url}`)));
        request.on("error", reject);
    });
}

/**
 * Unpacks a gzip or deflate body. The unpacked size has the same limit as the
 * downloaded size, so a small compressed answer cannot fill the memory.
 * Throws a RangeError past the limit.
 */
export function decodeBody(body: Buffer, contentEncoding: string, maxBytes = MAX_BYTES): Buffer {
    const encoding = contentEncoding.trim().toLowerCase();
    if (encoding === "gzip") {
        return zlib.gunzipSync(body, { maxOutputLength: maxBytes });
    }
    if (encoding === "deflate") {
        return zlib.inflateSync(body, { maxOutputLength: maxBytes });
    }
    return body;
}
