import { appendFileSync, readFileSync } from "node:fs";

// Loaded only in the disposable connected CMS. Capture destroy calls without contacting Cloudinary.
const fetchOriginal = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input);
  if (url.hostname === "127.0.0.1" || url.hostname === "localhost") return fetchOriginal(input, init);
  if (url.href !== "https://api.cloudinary.com/v1_1/testing/image/destroy")
    throw new Error("Unexpected external request in Cloudinary deletion test.");
  const request = new Request(input, init);
  const form = await request.formData();
  appendFileSync(process.env.CLOUDINARY_TEST_LOG, JSON.stringify(Object.fromEntries(form)) + "\n");
  const { status, result } = JSON.parse(readFileSync(process.env.CLOUDINARY_TEST_REPLY, "utf8"));
  return Response.json({ result }, { status });
};
