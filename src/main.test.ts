import { Children, isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Loads the page's real entry point with a stand-in for the browser, and reads what it renders.
const LISTED = [{ id: "demo", name: "Cirro demo", url: "https://demo.cirro.bio" }];
const HOME = "https://studio.example.org/nextstrain-studio/";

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

const page = vi.hoisted(() => ({ shown: null as unknown }));
vi.mock("react-dom/client", () => ({ default: { createRoot: () => ({ render: (node: unknown) => { page.shown = node; } }) } }));

let localStorage: Storage;
let sessionStorage: Storage;
let opened: string;
let answers: (url: string) => Response;

const shown = () => page.shown as ReactNode;
const html = () => renderToStaticMarkup(shown());

function find(node: ReactNode, has: (props: Record<string, unknown>) => boolean): ReactElement<Record<string, unknown>> | null {
  for (const child of Children.toArray(node)) {
    if (!isValidElement<Record<string, unknown>>(child)) continue;
    if (has(child.props)) return child;
    const inside = find([child.props.children, child.props.action] as ReactNode[], has);
    if (inside) return inside;
  }
  return null;
}

async function open(search: string) {
  page.shown = null;
  const location = Object.assign(new URL(search, HOME), { assign: (url: string) => { opened = url; } });
  const window = { location, localStorage, sessionStorage };
  vi.stubGlobal("window", Object.assign(window, { top: window, self: window }));
  vi.stubGlobal("localStorage", localStorage);
  vi.stubGlobal("document", { getElementById: () => null });
  vi.stubGlobal("fetch", async (url: string) => (url.endsWith("/tenants.json") ? Response.json({ tenants: LISTED }) : answers(url)));
  vi.resetModules();
  await import("./main");
}

beforeEach(() => {
  vi.stubEnv("BASE_URL", "/nextstrain-studio/");
  localStorage = storage();
  sessionStorage = storage();
  opened = "";
});

describe("an address that doesn't answer", () => {
  it("is questioned before the connection, and not remembered", async () => {
    localStorage.setItem("nextstrain-studio.last-tenant", "demo");
    answers = () => { throw new TypeError("Failed to fetch"); };
    await open("");
    const { chooseTenant, tenantNamed } = await import("./tenants");
    chooseTenant(tenantNamed("acne", [])!);
    await open(new URL(opened).search);
    await vi.waitFor(() => expect(html()).toContain("reach acne.cirro.bio"));
    expect(html()).toMatch(/check the address.*connection/i);
    expect(localStorage.getItem("nextstrain-studio.tenant")).toBeNull();
    expect(localStorage.getItem("nextstrain-studio.last-tenant")).toBe("demo");
  });

  it("stays open for someone signed in to it, so a reload tries again", async () => {
    localStorage.setItem("nextstrain-studio.tenant", "acme");
    sessionStorage.setItem("oidc.user:https://acme.cirro.bio:client", "{}");
    answers = () => new Response(null, { status: 503 });
    for (const load of ["first", "reload"]) {
      await open("");
      await vi.waitFor(() => expect(html(), load).toContain("reach acme.cirro.bio"));
    }
    answers = () => Response.json({ tenantInfo: { name: "Acme Labs" }, maintenanceModeEnabled: true });
    await open("");
    await vi.waitFor(() => expect(html()).toContain("Acme Labs is in maintenance"));
  });

  it("is remembered once it answers, when the user chose it", async () => {
    answers = (url) =>
      url.endsWith("/api/info/system") ? Response.json({ tenantInfo: { name: "Acme Labs" } })
        : Response.json({ registration_endpoint: "https://acme.cirro.bio/api/auth/register", client_id: "c" });
    localStorage.setItem("nextstrain-studio.tenant", "acme");
    await open("?tenant=acme");
    await vi.waitFor(() => expect(html()).toContain("Log in to Acme Labs"));
    expect(localStorage.getItem("nextstrain-studio.last-tenant")).toBeNull();
    sessionStorage.setItem("nextstrain-studio.sign-in-now", "1");
    await open("?tenant=acme");
    await vi.waitFor(() => expect(localStorage.getItem("nextstrain-studio.last-tenant")).toBe("acme"));
  });
});

describe("Back on the page a link to an unlisted Cirro shows", () => {
  it("returns someone signed in to their own Cirro", async () => {
    localStorage.setItem("nextstrain-studio.tenant", "demo");
    sessionStorage.setItem("oidc.user:https://demo.cirro.bio:client", "{}");
    answers = () => { throw new Error("nothing may be asked yet"); };
    await open("?tenant=acme&project=p1");
    await vi.waitFor(() => expect(html()).toContain("Log in to acme.cirro.bio"));
    (find(shown(), (p) => "onBack" in p)!.props.onBack as () => void)();
    expect(opened).toBe(HOME);
    await open("");
    await vi.waitFor(() => expect(html()).toContain("Cirro demo"));
  });
});
