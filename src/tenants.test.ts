import { beforeEach, describe, expect, it, vi } from "vitest";
import published from "../deploy/tenants.json";
import type { Tenant } from "./tenants";

// Just enough of a browser: an address and the two storages.
function storage(): Storage {
  const items = new Map<string, string>();
  return {
    get length() { return items.size; },
    clear: () => items.clear(),
    getItem: (k) => items.get(k) ?? null,
    key: (i) => [...items.keys()][i] ?? null,
    removeItem: (k) => void items.delete(k),
    setItem: (k, v) => void items.set(k, String(v)),
  };
}

let opened = "";
const location = Object.assign(new URL("https://studio.example.org/nextstrain-studio/"), { assign: (url: string) => { opened = url; } });
const localStorage = storage();
const sessionStorage = storage();
vi.stubGlobal("localStorage", localStorage);
vi.stubGlobal("window", { location, localStorage, sessionStorage });
// Under a path, as on GitHub Pages, sign-ins are kept in sessionStorage.
vi.stubEnv("BASE_URL", "/nextstrain-studio/");

const { chooseTenant, lastTenant, startOf, tenantNamed } = await import("./tenants");
const { createSignIn } = await import("./auth");

const LISTED: Tenant[] = [{ id: "app", name: "Cirro", url: "https://app.cirro.bio" }];
const ACME: Tenant = { id: "acme", name: "acme.cirro.bio", url: "https://acme.cirro.bio" };
const ELSEWHERE: Tenant = { id: "cirro.example.org", name: "cirro.example.org", url: "https://cirro.example.org" };

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  location.search = "";
  opened = "";
});

describe("the published tenant list", () => {
  it("names only Cirro's own tenants", () => {
    expect(published.tenants.map((t) => t.url).filter((url) => !/^https:\/\/(app|dev|demo)\.cirro\.bio$/.test(url))).toEqual([]);
  });
});

describe("tenantNamed", () => {
  it("takes the first part of a cirro.bio address, or all of it", () => {
    for (const text of ["acme", " Acme ", "acme.cirro.bio", "https://acme.cirro.bio/", "ACME.CIRRO.BIO"]) expect(tenantNamed(text, LISTED)).toEqual(ACME);
  });

  it("finds a listed tenant by name, id or address first", () => {
    for (const text of ["Cirro", "app", "app.cirro.bio"]) expect(tenantNamed(text, LISTED)).toBe(LISTED[0]);
  });

  it("waits for a pick while a first part matches suggestions, but takes a whole address", () => {
    const listed = [...LISTED, { id: "demo", name: "Cirro demo", url: "https://demo.cirro.bio" }];
    for (const text of ["cir", " Cir ", "dem"]) expect(tenantNamed(text, listed)).toBeNull();
    expect(tenantNamed("cir.cirro.bio", listed)?.url).toBe("https://cir.cirro.bio");
    expect(tenantNamed("mo.cirro.bio", listed)?.url).toBe("https://mo.cirro.bio");
    expect(tenantNamed("demo", listed)).toBe(listed[1]);
    expect(tenantNamed("acme", listed)).toEqual(ACME);
  });

  it("still takes a whole address on another domain", () => {
    expect(tenantNamed("https://cirro.example.org", LISTED)).toEqual(ELSEWHERE);
  });

  it("takes nothing that isn't an address", () => {
    for (const text of ["", "  ", "acme labs", "-acme", "acme-", "-acme.cirro.bio", "acme-.cirro.bio", "acme.-example.org", `${"x".repeat(64)}.cirro.bio`, "https://acme.cirro.bio/api", "acme@evil.example", "x".repeat(64)]) expect(tenantNamed(text, LISTED)).toBeNull();
  });
});

describe("startOf", () => {
  it("opens a listed tenant from a link", () => {
    location.search = "?tenant=app&project=p1";
    expect(startOf(LISTED)).toEqual({ tenant: LISTED[0] });
  });

  it("asks before opening an unlisted Cirro a link names, then keeps the link's page", () => {
    for (const named of ["acme", "acme.cirro.bio"]) {
      localStorage.clear();
      location.search = `?tenant=${named}&project=p1`;
      expect(startOf(LISTED)).toEqual({ linked: ACME });
      expect(localStorage.length).toBe(0);
      chooseTenant(ACME);
      expect(new URL(opened).search).toBe("?tenant=acme&project=p1");
      location.search = new URL(opened).search;
      expect(startOf(LISTED)).toEqual({ tenant: ACME });
    }
  });

  it("ignores a link to a deeper host on cirro.bio, where apps are served, or to a malformed one", () => {
    for (const named of ["other.apps.cirro.bio", "apps.acme.cirro.bio", "-acme.cirro.bio", "acme-.cirro.bio", "-acme"]) {
      location.search = `?tenant=${named}`;
      expect(startOf(LISTED)).toEqual({ signedOut: true });
    }
  });

  it("ignores a link to an unlisted host on another domain, unless the user chose it", () => {
    for (const named of ["cirro.example.org", "acme.cirro.bio.example.org", "acmecirro.bio"]) {
      location.search = `?tenant=${named}`;
      expect(startOf(LISTED)).toEqual({ signedOut: true });
    }
    localStorage.setItem("nextstrain-studio.tenant", "app");
    sessionStorage.setItem("oidc.user:https://app.cirro.bio:client", "{}");
    expect(startOf(LISTED)).toEqual({ tenant: LISTED[0] });
    location.search = "?tenant=cirro.example.org";
    localStorage.setItem("nextstrain-studio.tenant", "cirro.example.org");
    expect(startOf(LISTED)).toEqual({ tenant: ELSEWHERE });
  });

  it("opens an unlisted tenant this tab is signed in to, whichever was chosen since", () => {
    localStorage.setItem("nextstrain-studio.tenant", "app");
    sessionStorage.setItem("oidc.user:https://acme.cirro.bio:client", "{}");
    location.search = "?tenant=acme";
    expect(startOf(LISTED)).toEqual({ tenant: ACME });
  });

  it("knows a tenant saved while it was listed, or under its whole address", () => {
    for (const id of ["acme", "acme.cirro.bio"]) {
      localStorage.setItem("nextstrain-studio.tenant", id);
      localStorage.setItem("nextstrain-studio.last-tenant", id);
      location.search = "?tenant=acme";
      expect(startOf(LISTED)).toEqual({ tenant: ACME });
      expect(lastTenant(LISTED)).toEqual(ACME);
    }
  });

  it("returns from sign-in to the unlisted tenant this tab signed in to", () => {
    localStorage.setItem("nextstrain-studio.tenant", "app");
    sessionStorage.setItem("nextstrain-studio.sign-in-tenant", "acme");
    location.search = "?code=x&state=y";
    expect(startOf(LISTED)).toEqual({ tenant: ACME });
  });
});

describe("the client ID of a typed tenant", () => {
  it("comes from that tenant, asked with the same request as for a listed one", async () => {
    const asked: { url: string; body?: unknown }[] = [];
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      asked.push({ url, body: init?.body && JSON.parse(String(init.body)) });
      const origin = new URL(url).origin;
      return Response.json(init ? { client_id: `client-of-${origin}` } : { registration_endpoint: `${origin}/api/auth/register` });
    });
    const typed = tenantNamed("acme", LISTED)!;
    const listed = { ...ACME, name: "Acme" };
    for (const t of [typed, listed]) expect((await createSignIn(t.url, t.clientId)).settings.client_id).toBe("client-of-https://acme.cirro.bio");
    expect(asked.map((a) => a.url)).toEqual([
      "https://acme.cirro.bio/.well-known/oauth-authorization-server",
      "https://acme.cirro.bio/api/auth/register",
      "https://acme.cirro.bio/.well-known/oauth-authorization-server",
      "https://acme.cirro.bio/api/auth/register",
    ]);
    expect(asked[1]).toEqual(asked[3]);
  });
});
