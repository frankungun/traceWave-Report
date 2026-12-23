import { test, expect } from "../../fixtures";

// Standalone API tests against JSONPlaceholder, a public fake REST API.
const BREAK = process.env.DEMO_BREAK === "1";
const API = "https://jsonplaceholder.typicode.com";

test.describe("@api @posts Posts API", () => {
  test("@smoke @api listing posts returns 100 items", async ({ tracked }) => {
    const res = await tracked.get(`${API}/posts`);
    expect(res.status()).toBe(200);
    expect(await res.json()).toHaveLength(100);
  });

  test("@api a single post has the documented fields", async ({ tracked }) => {
    const res = await tracked.get(`${API}/posts/1`);
    expect(res.status()).toBe(200);
    expect(Object.keys(await res.json()).sort()).toEqual(["body", "id", "title", "userId"]);
  });

  test("@api creating a post echoes the new resource", async ({ tracked }) => {
    const res = await tracked.post(`${API}/posts`, { data: { title: "traceWave", body: "demo", userId: 1 } });
    expect(res.status()).toBe(201);
    expect((await res.json()).title).toBe("traceWave");
  });

  test("@api an unknown post returns 404 (expected negative response)", async ({ tracked }) => {
    const res = await tracked.get(`${API}/posts/99999`);
    expect(res.status()).toBe(404);
  });

  test("@api comments of a post are returned", async ({ tracked }) => {
    const res = await tracked.get(`${API}/comments?postId=1`);
    expect(res.status()).toBe(200);
    expect(await res.json()).toHaveLength(5);
  });

  test("@regression @api the first post belongs to the documented author", async ({ tracked }) => {
    const res = await tracked.get(`${API}/posts/1`);
    expect(res.status()).toBe(200);
    // Intentionally wrong expectation (demo): post 1 belongs to user 1.
    expect((await res.json()).userId).toBe(BREAK ? 2 : 1);
  });
});
