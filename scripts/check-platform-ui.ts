import { MongoMemoryReplSet } from "mongodb-memory-server";
import mongoose from "mongoose";
import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { cp, mkdtemp, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import { SignJWT } from "jose";
import {
  User,
  Booking,
  Quote,
  Organization,
  Zone,
  Slot,
  Post,
} from "../src/lib/models";
import { DriverApplication,OperationsPolicy,UploadAsset,Notification,Assignment,Evidence } from "../src/lib/operations/models";
import { adminLinks } from "../src/lib/admin-links";
async function main() {
  const project = resolve(process.argv[2] ?? ".");
  const output = await mkdtemp(resolve(tmpdir(), "wwp-platform-ui-"));
  // A second dev compiler in the project can overwrite the running app's route manifests.
  const testApp = process.env.UI_DEV ? resolve(output, "app-copy") : null;
  const directory = testApp ?? project;
  const replica = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  const secret = randomBytes(32).toString("hex");
  const port = 3437;
  const origin = `http://localhost:${port}`;
  const uploadedImage =
    "https://res.cloudinary.com/cfgipbsv/image/upload/v1/admin-test-image.png";
  const uploadBytes = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j6V8AAAAASUVORK5CYII=",
    "base64",
  );
  let server: ReturnType<typeof spawn> | undefined;
  let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
  try {
    if (testApp) {
      for (const entry of [
        "src",
        "public",
        "package.json",
        "next.config.ts",
        "postcss.config.mjs",
        "tsconfig.json",
      ]) {
        await cp(resolve(project, entry), resolve(testApp, entry), {
          recursive: true,
        });
      }
      await symlink(
        resolve(project, "node_modules"),
        resolve(testApp, "node_modules"),
        "junction",
      );
    }
    await mongoose.connect(replica.getUri("wwp_ui_test"));
    const owner = await User.create({
      name: "UI test owner",
      email: "owner@example.test",
      passwordHash: "not-a-login",
      role: "superadmin",
    });
    const reviewer = await User.create({
      name: "UI test reviewer",email:"reviewer@example.test",passwordHash:"not-a-login",role:"admin"
    });
    const driver = await User.create({
      name: "UI test applicant",
      email: "driver@example.test",
      passwordHash: "not-a-login",
      role: "driver",
    });
    const customerPassword = randomBytes(18).toString("hex");
    const customer = await User.create({
      name: "UI test customer",
      email: "customer@example.test",
      passwordHash: await bcrypt.hash(customerPassword, 10),
      role: "customer",
    });
    const business = await User.create({
      name: "UI test manager",
      email: "business@example.test",
      passwordHash: "not-a-login",
      role: "business",
    });
    const organization = await Organization.create({
      name: "UI test business",
      legalName: "UI Test Business",
      managerId: business._id,
      billingEmail: "billing@example.test",
      sites: [],
    });
    await User.updateOne(
      { _id: business._id },
      { $set: { organizationId: organization._id } },
    );
    await DriverApplication.create({
      userId: driver._id,
      legalName: "UI test applicant",
      status: "draft",
      draft: {
        legalName: "UI test applicant",
        dateOfBirth: "1990-01-01",
        basedIn: "London",
        phone: "07123456789",
        hasFullUkLicence: true,
        ownsVan: false,
        licenceCategories: ["B"],
        licenceExpiresAt: "2035-01-01",
        yearsHeld: 10,
        carrierReference: "TEST-CARRIER",
        carrierRelationship: "Company review",
        carrierExpiresAt: "2035-01-01",
      },
    });
    const submittedApplicant = await User.create({
      name: "Applicant awaiting review",
      email: "submitted-driver@example.test", driverPasswordPending:true,
      passwordHash: "not-a-login",
      role: "driver",
    });
    const previewIds=[new mongoose.Types.ObjectId(),new mongoose.Types.ObjectId(),new mongoose.Types.ObjectId()];
    const submittedApplication=await DriverApplication.create({
      documents:["identity","licence","mot"].map((kind,i)=>({kind,assetId:previewIds[i]})),
      userId: submittedApplicant._id,
      legalName: "Applicant awaiting review",
      submittedAt:new Date(),status: "submitted",
    });
    const booking = await Booking.create({
      userId: customer._id,
      reference: "UI-TEST-JOB",
      contact: { name: customer.name, email: customer.email, phone: "07123 456789" },
      address: { postcode: "SW1A 1AA", line1: "Test address", city: "London" },
      status: "confirmed",
      paymentStatus: "paid",
      price: { totalMinor: 12000, vatMinor: 2000 },
      scheduledAt: new Date(Date.now() + 86400_000),
    });
    const pendingBooking = await Booking.create({
      reference: "UI-PENDING",
      userId: customer._id,
      idempotencyKey: "ui-pending",
      status: "pending_payment",
      paymentStatus: "pending",
      kind:"load", loadKey:"small",stairs:true,
      contact:{name:"Saved Customer",email:customer.email,phone:"07123 456789"},
      address:{line1:"10 Saved Road",city:"London",postcode:"SW1A 1AA",notes:"Side gate"},
      items:[{key:"small",title:"Small load",qty:1,unitMinor:11500}],
      price: {totalMinor: 13500,surchargeMinor:2000,surcharges:{stairs:2000}},
      scheduledAt: new Date(Date.now() + 2 * 86400_000),
      checkoutExpiresAt: new Date(Date.now() + 3600_000),
      createdAt: new Date(Date.now() - 300_000),
    });
    await Booking.create({
      userId:customer._id, reference:"UI-EXPIRED",idempotencyKey:"ui-expired",
      kind:"items",items:[{key:"chair",qty:2,title:"Chair",unitMinor:1900}],
      longCarry:true,stairs:false,contact:pendingBooking.contact,address:pendingBooking.address,
      price:{totalMinor:5300},checkoutExpiresAt:new Date(0),createdAt:new Date(Date.now()-86400_000),
    });
    const photoQuote = await Quote.create({
      reference: "UI-TEST-QUOTE",
      customer: { name: customer.name, email: customer.email },
      photos: [{ secureUrl: uploadedImage }],
      kind: "photo",
      status: "awaiting_customer",
      totalMinor: 13800,
    });
    const zone = await Zone.create({
      name: "UI modal area",
      prefixes: ["E1"],
      capacity: 3,
      allowedDays: [1, 2, 3, 4, 5],
      active: true,
    });
    await Slot.create({
      zoneId: zone._id,
      start: new Date(Date.now() + 86400_000),
      end: new Date(Date.now() + 90000_000),
      capacity: 3,
      reservedCount: 1,
      active: true,
    });
    await Post.create({
      slug: "ui-modal-test",
      title: "UI modal article",
      body: "Full article text for checking record details and editing in a modal.",
      excerpt: "UI test summary",
      published: false,
    });
    server = spawn(
      process.execPath,
      [
        resolve("node_modules/next/dist/bin/next"),
        process.env.UI_DEV ? "dev" : "start",
        directory,
        "-p",
        String(port),
        "-H",
        "localhost",
      ],
      {
        cwd: directory,
        env: {
          ...process.env,
          MONGODB_URI: replica.getUri("wwp_ui_test"),
          SESSION_SECRET: secret,
          DRIVER_DATA_KEY: randomBytes(32).toString("hex"),
          RESEND_API_KEY: "",
          STRIPE_SECRET_KEY: "",
          NOTIFICATION_FROM_EMAIL: "",
        },
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    let logs = "";
    server.stdout?.on("data", (chunk) => {
      logs = (logs + String(chunk)).slice(-6000);
    });
    server.stderr?.on("data", (chunk) => {
      logs = (logs + String(chunk)).slice(-6000);
    });
    let ready = false;
    for (let attempt = 0; attempt < 80; attempt++) {
      try {
        if ((await fetch(origin + "/driver/login")).ok) {
          ready = true;
          break;
        }
      } catch {
        /* The temporary server is starting. */
      }
      await new Promise((done) => setTimeout(done, 250));
    }
    if (!ready) throw Error(`UI server did not start: ${logs}`);
    const coverage = await fetch(origin + "/api/coverage/check", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ postcode: "invalid" }),
    });
    if (coverage.status !== 422)
      throw Error(
        `Coverage route missing or not validating input: ${coverage.status}`,
      );
    if (!process.env.UI_ONLY || process.env.UI_ONLY.split(",").includes("/admin/notifications")) {
      // The UI server has no Resend key. Verify the actual Next.js after-response worker runs.
      const reset = await fetch(origin + "/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({email: customer.email}),
      });
      if (!reset.ok) throw Error("Could not enqueue the test reset email");
      const paused = "Queued email delivery paused until Resend is configured";
      for (let n = 0; n < 50 && !logs.includes(paused); n++)
        await new Promise((done) => setTimeout(done, 100));
      if (!logs.includes(paused)) throw Error("Email worker did not run after the request");
    }
    browser = await chromium.launch({ headless: true });
    const scenarios = [
      { path: "/", role: "public", userId: "" },
      { path: "/book/details", role: "public", userId: "" },
      { path: "/book/load", role: "public", userId: "" },
      { path: "/book/items", role: "public", userId: "" },
      { path: "/book/schedule", role: "public", userId: "" },
      { path: "/book/checkout", role: "public", userId: "" },
      { path: "/book/photo-quote", role: "public", userId: "" },
      { path: "/login", role: "public", userId: "" },
      { path: "/register", role: "public", userId: "" },
      { path: "/forgot-password", role: "public", userId: "" },
      {
        path: "/reset-password?token=" + "a".repeat(64),
        role: "public",
        userId: "",
      },
      ...adminLinks.map(({ href }) => ({
        path: href,
        role: "superadmin",
        userId: String(owner._id),
      })),
      ...["/portal/sites", "/portal/reports", "/portal/invoices"].map(
        (path) => ({ path, role: "business", userId: String(business._id) }),
      ),
      ...["/account","/account/bookings","/account/documents","/account/profile"].map(path=>({path, role:"customer", userId:String(customer._id)})),
      {
        path: `/account/bookings/${booking._id}`,
        role: "customer",
        userId: String(customer._id),
      },
      { path: "/work-with-us", role: "public", userId: "" },
      { path: "/driver/login", role: "public", userId: "" },
      { path: "/driver/apply", role: "public", userId: "" },
      { path: "/driver/apply", role: "driver", userId: String(driver._id) },
      { path: "/driver", role: "driver", userId: String(driver._id) },
      {
        path: `/admin/quotes/${photoQuote._id}`,
        role: "superadmin",
        userId: String(owner._id),
      },
      {
        path: `/admin/jobs/${booking._id}`,
        role: "superadmin",
        userId: String(owner._id),
      },
      {
        path: `/admin/drivers/${submittedApplication._id}`,
        role: "superadmin",
        userId: String(owner._id),
      },
      {
        path: "/admin/operations-settings",
        role: "admin",
        userId: String(reviewer._id),
      },
    ];
    let checks = 0;
    let handlingPrice = 25;
    for (const width of [320, 375, 390, 1440]) {
      for (const scenario of scenarios.filter(
        (item) =>
          !process.env.UI_ONLY ||
          process.env.UI_ONLY.split(",").includes(item.path) || (item.path.startsWith("/admin/") && process.env.UI_ONLY.split(",").includes(item.path.split("/").slice(0,3).join("/"))),
      )) {
        const context = await browser.newContext({
          viewport: { width, height: 900 },
        });
        if (scenario.userId) {
          const token = await new SignJWT({ role: scenario.role })
            .setProtectedHeader({ alg: "HS256" })
            .setSubject(scenario.userId)
            .setIssuedAt()
            .setExpirationTime("1h")
            .sign(new TextEncoder().encode(secret));
          await context.addCookies([
            { name: "wwp_session", value: token, url: origin },
          ]);
        }
        const page = await context.newPage();
        let displayedPrice = 12345;
        let releaseInitialPrices = () => {};
        const initialPrices = new Promise<void>((done) => {
          releaseInitialPrices = done;
        });
        let failPrices = false;
        const selectionPricePage = ["/book/load", "/book/items"].includes(
          scenario.path,
        );
        const pricePage = [
          "/book/load",
          "/book/items",
          "/book/schedule",
          "/book/checkout",
        ].includes(scenario.path);
        if (["/book/load", "/book/items"].includes(scenario.path)) {
          const kind = scenario.path === "/book/load" ? "loads" : "items";
          await page.route(`**/api/catalog/${kind}`, async (route) => {
            await initialPrices;
            if (failPrices)
              return route.fulfill({
                status: 503,
                json: {
                  error:
                    "Service is temporarily unavailable. Please try again.",
                },
              });
            const response = await route.fetch();
            const data = await response.json();
            for (const row of data[kind])
              row[kind === "loads" ? "base" : "price"] = displayedPrice;
            await route.fulfill({ json: data });
          });
        }
        if (["/book/schedule", "/book/checkout"].includes(scenario.path)) {
          await context.addInitScript(() =>
            localStorage.setItem(
              "wwp_draft",
              JSON.stringify({
                kind: "load",
                loadKey: "mini",
                selected: true,
                postcode: "SW1A 1AA",
                stairs: true,
                longCarry: true,
                specialHandling: false,
                address: {
                  line1: "10 Example Street",
                  city: "London",
                  postcode: "SW1A 1AA",
                  notes: "",
                },
              }),
            ),
          );
          await page.route("**/api/quotes/estimate", (route) =>
            route.fulfill({
              json: {
                estimate: {
                  subtotalMinor: displayedPrice - 3500,
                  surcharges: { stairs: 2000, longCarry: 1500, area: 0, specialHandling: 0 },
                  surchargeMinor: 3500,
                  vatMinor: 0,
                  totalMinor: displayedPrice,
                  lines: [
                    { title: "Mini load", qty: 1, unitMinor: displayedPrice - 3500 },
                  ],
                },
              },
            }),
          );
        }
        const addressPage = ["/book/details", "/book/photo-quote"].includes(
          scenario.path,
        );
        if (addressPage) {
          await context.addInitScript(() =>
            localStorage.setItem(
              "wwp_draft",
              JSON.stringify({
                kind: "load",
                loadKey: "mini",
                selected: true,
                postcode: "SW1A 1AA",
                stairs: false,
                longCarry: false,
                specialHandling: false,
                contact: {
                  name: "Test Customer",
                  email: "customer@example.test",
                  phone: "+447123456789",
                  business: false,
                  whatsapp: false,
                },
              }),
            ),
          );
          await page.route("**/api/postcodes/lookup?**", (route) => {
            const code = new URL(route.request().url()).searchParams
              .get("postcode")
              ?.replace(/\s/g, "")
              .toUpperCase();
            if (code === "B11BB")
              return route.fulfill({
                status: 503,
                json: {
                  error:
                    "Postcode lookup is temporarily unavailable. Please try again shortly.",
                },
              });
            return route.fulfill({
              json: {
                postcode: code === "SW1A1AA" ? "SW1A 1AA" : "M1 1AE",
                district: code === "SW1A1AA" ? "Westminster" : "Manchester",
              },
            });
          });
        }
        const queuePage = ["/admin", "/admin/jobs", "/admin/quotes"].includes(scenario.path);
        const tablePage = [
          "/admin/catalog",
          "/admin/content",
          "/admin/slots",
          "/admin/areas",
          "/admin/pricing",
          "/admin/customers",
        ].includes(scenario.path);
        if (
          process.env.UI_LOADING &&
          (tablePage || queuePage)
        ) {
          let first = true;
          await page.route(
            tablePage ? "**/api/admin/collections?**" : "**/api/operations?**",
            async (route) => {
              if (first && route.request().method() === "GET") {
                first = false;
                await new Promise((done) => setTimeout(done, 1500));
              }
              await route.continue();
            },
          );
        }
        await page.route("**/api/admin/images", (route) =>
          route.fulfill({ status: 201, json: { secureUrl: uploadedImage } }),
        );
        await page.route(uploadedImage, (route) =>
          route.fulfill({ contentType: "image/png", body: uploadBytes }),
        );
        const errors: string[] = [];
        page.on("pageerror", (error) => errors.push(error.message));
        await page.goto(origin + scenario.path, {
          waitUntil: "domcontentloaded",
        });
        if (
          process.env.UI_LOADING &&
          (tablePage || queuePage)
        ) {
          await page.locator('.data-table[aria-busy="true"] .admin-skeleton-block').first().waitFor();
          if (
            tablePage &&
            (await page.getByText("No results found", { exact: true }).count())
          )
            throw Error("Empty state displayed while records are loading");
          await page.screenshot({
            path: resolve(
              output,
              `${width}-${scenario.path.replace(/[^a-z0-9]/gi, "_")}-loading.png`,
            ),
          });
          await page.locator('.data-table[aria-busy="false"]').first().waitFor();
        }
        await page.waitForTimeout(500);
        if (scenario.path === "/") {
          const banner = page.locator(".closing-panel");
          const headline = banner.getByRole("heading", {
            name: "A fresh start looks good on you.",
          });
          const booking = banner.getByRole("link", {
            name: "Book your collection",
          });
          await headline.scrollIntoViewIfNeeded();
          await booking.waitFor();
          if ((await booking.getAttribute("href")) !== "/book")
            throw Error("Homepage banner must link to the booking flow");
          await banner.screenshot({ path: resolve(output, `${width}-homepage-banner.png`) });
        }
        if(scenario.path==="/admin/drivers"){
          await page.getByRole("link",{name:"Applicant awaiting review"}).waitFor();
          const filter=page.getByRole("combobox",{name:"Filter by status"});
          if((await filter.boundingBox())!.width<120)throw Error("Driver status filter is clipped");
        }
        const backTargets:Record<string,string>={
          "/driver/apply":scenario.userId?"/driver":"/work-with-us",
          "/account/profile":"/account","/account/documents":"/account","/account/bookings":"/account",
          "/book/photo-quote":"/book","/book/load":"/book","/book/items":"/book",
          "/forgot-password":"/login","/portal/sites":"/portal",
          [`/admin/drivers/${submittedApplication._id}`]:"/admin/drivers",
          [`/account/bookings/${booking._id}`]:"/account/bookings",
        };
        if(backTargets[scenario.path]){
          const back=page.locator("a.page-back");
          await back.waitFor();
          const bounds=await back.boundingBox();
          if(await back.getAttribute("href")!==backTargets[scenario.path]||!bounds||bounds.height<44||bounds.x<0||bounds.x+bounds.width>width+1)
            throw Error("Invalid return link on "+scenario.path+" "+JSON.stringify({bounds,href:await back.getAttribute("href"),width}));
          if(scenario.path==="/book/photo-quote" && bounds.y>(await page.locator("h1").first().boundingBox())!.y)
            throw Error("Quote back link below title");
        }
        if (scenario.path.startsWith("/admin/drivers/")) {
          const fixture=await context.newPage();
          await fixture.setContent('<h1>Test licence</h1><div style="break-before:page"><h1>Second page</h1></div>');
          const pdf=await fixture.pdf();
          await fixture.close();
          await page.route("**/api/assets/*", route=>{
            const url=route.request().url();
            if(url.endsWith(String(previewIds[0])))return route.fulfill({contentType:"image/png",body:uploadBytes});
            if(url.endsWith(String(previewIds[1])))return route.fulfill({contentType:"application/pdf",headers:{"Content-Disposition":"attachment"},body:pdf});
            return route.fulfill({status:403,json:{error:"File is private"}});
          });
          const preview=page.locator("dialog.driver-preview");
          await page.getByRole("button",{name:"Preview Proof of identity"}).click();
          await preview.locator("img").waitFor();
          await preview.getByRole("button",{name:"Zoom in"}).click();
          await preview.getByText("150%").waitFor();
          await preview.getByRole("button",{name:"Next document"}).click();
          await preview.locator("canvas:visible, [role=alert]").first().waitFor();
          if(await preview.getByRole("alert").count())throw Error("PDF preview failed "+errors.join(" "));
          await preview.getByRole("button",{name:"Next page"}).click();
          await preview.locator('canvas[aria-label$="page 2"]:visible').waitFor();
          if(await preview.evaluate(el=>el.scrollWidth>el.clientWidth+1))throw Error("Document modal overflows");
          await page.screenshot({path:resolve(output,width+"-driver-preview.png")});
          await preview.getByRole("button",{name:"Next document"}).click();
          await preview.getByRole("alert").waitFor();
          await page.keyboard.press("Escape");
          await preview.waitFor({state:"hidden"});
          await page.getByRole("button",{name:"Preview Proof of identity"}).click();
          await preview.getByRole("button",{name:"Close preview"}).click();
          await page.getByText("Before approval",{exact:true}).waitFor();
          if(!await OperationsPolicy.exists({key:"operations",approved:true})){
            const link=page.getByRole("link",{name:/Open operational policy/});
            if(await link.getAttribute("href")!=="/admin/operations-settings")throw Error("Missing policy shortcut");
            await page.getByRole("button",{name:"Check again",exact:true}).click();
          }
          await page.getByRole("combobox",{name:"Decision"}).click();
          await page.getByRole("option",{name:"Approve and activate"}).click();
          if(await page.getByRole("button",{name:"Approve and activate"}).isEnabled())throw Error("Incomplete application can be activated");
          if(width===1440){
            const kinds=["identity","licence","insurance","carrier","vehicle_front","vehicle_side","vehicle_load","mot"];
            const future=new Date(Date.now()+365*86400000);
            const files=await UploadAsset.create(kinds.map(kind=>({ownerId:submittedApplicant._id,purpose:"driver_document",publicId:"test-approval/"+kind})));
            await OperationsPolicy.updateOne({key:"operations"},{$set:{approved:true,minAge:21,maxPoints:6}},{upsert:true});
            await DriverApplication.updateOne({_id:submittedApplication._id},{$set:{
              dateOfBirth:new Date("1990-01-01"),points:0,disqualified:false,hasFullUkLicence:true,
              ownsVan:true,vehicleTaxConfirmed:true,vehicleRegistration:"UI123",capacityM3:3,capacityKg:500,
              licenceExpiresAt:future,insuranceExpiresAt:future,carrierExpiresAt:future,motExpiresAt:future,
              documents:files.map((file,i)=>({kind:kinds[i],assetId:file._id}))
            }});
            await page.reload();
            await page.getByRole("combobox",{name:"Decision"}).click();
            await page.getByRole("option",{name:"Approve and activate"}).click();
            const checks=page.getByRole("checkbox",{name:/checked and accepted/});
            for(let n=0;n<6;n++)await checks.nth(n).check();
            await page.locator('textarea[name="note"]').fill("All records checked");
            await page.getByRole("button",{name:"Approve and activate"}).click();
            await page.getByText(/Approved. A password setup email has been queued/).waitFor();
            if(!await Notification.exists({recipientId:submittedApplicant._id,event:"driver_password_setup"}))throw Error("Approval did not queue setup");
          }
        }
        if (scenario.path==="/driver"){
          for(const name of ["Jobs","Earnings","Alerts","Profile","Home"]){
            await page.getByRole("navigation",{name:"Driver workspace"}).getByRole("button",{name,exact:true}).click();
            if(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth+1))throw Error("Driver tab overflows: "+name);
          }
          await page.getByRole("button",{name:"Profile",exact:true}).click();
          await page.getByRole("button",{name:"Back to driver home"}).click();
          await page.getByRole("heading",{name:"Next collection"}).waitFor();
          if(await page.locator("footer").count())throw Error("Public footer in driver app");
          if(width===1440){
            const future=new Date(Date.now()+365*86400000);
            await OperationsPolicy.updateOne({key:"operations"},{$set:{approved:true,minAge:21,maxPoints:6}},{upsert:true});
            await DriverApplication.updateOne({userId:driver._id},{$set:{status:"active",dateOfBirth:new Date("1990-01-01"),points:0,disqualified:false,hasFullUkLicence:true,
              licenceExpiresAt:future,insuranceExpiresAt:future,carrierExpiresAt:future,motExpiresAt:future,
              checks:{identity:true,licence:true,insurance:true,vehicle:true,carrier:true,contract:true}}});
            const job=await Booking.create({reference:"UI-COLLECTION",idempotencyKey:"driver-ui-collection",status:"assigned",scheduledAt:new Date(),userId:customer._id,address:{postcode:"SW1A 1AA"}});
            const assignment=await Assignment.create({bookingId:job._id,driverId:driver._id,offerMinor:3500,status:"accepted",acceptedAt:new Date(),facilityId:new mongoose.Types.ObjectId()});
            await Booking.updateOne({_id:job._id},{assignmentId:assignment._id});
            await page.reload();
            await page.getByRole("button",{name:"Continue collection"}).click();
            await page.locator('input[name="wasteDescription"]').fill("Furniture");
            await page.getByText("Evidence saved",{exact:true}).waitFor();
            await page.getByRole("button",{name:"Mark en route"}).click();
            await page.getByRole("button",{name:"Mark arrived"}).waitFor();
            if(!await Evidence.exists({assignmentId:assignment._id,wasteDescription:"Furniture"}))throw Error("Evidence lost on milestone");
          }
        }
        if (scenario.path === "/driver/apply" && scenario.userId) {
          const field = page.locator('input[name="postcode"]');
          await field.fill("bad");
          await field.blur();
          await page.getByText(/Enter a full UK postcode/).waitFor();
          await field.fill("SW1A 1AA");
          await page.getByText(/Enter a full UK postcode/).waitFor({ state: "hidden" });
          const next = page.getByRole("button", { name: "Continue", exact: true });
          await next.click();
          await page.locator('[name="licenceLastEight"]').fill("TEST1234");
          await page.locator('[name="dvlaCheckCode"]').fill("TEST-CODE");
          await next.click();
          await next.click();
          await next.click();
          const coverage = page.locator('[name="coveragePrefixes"]');
          await coverage.fill("London");
          await coverage.blur();
          const hint = page.getByText(/Enter up to 60 UK postcode districts/);
          await hint.waitFor();
          await next.click();
          await coverage.fill("sw1a 1aa, E1");
          await hint.waitFor({ state: "hidden" });
          await next.click();
          const box = page.locator(".driver-upload").first();
          await box.waitFor();
          await next.click();
          await page.getByText("Upload your document to continue.").first().waitFor();
          let uploadCount = 0;
          await page.route("**/api/uploads", (route) =>
            route.fulfill({ json: { assetId: String(++uploadCount).repeat(24) } }),
          );
          for (const [index, action] of ["Upload", "Replace"].entries()) {
            await box.getByText(action + " document").waitFor();
            const chooser = page.waitForEvent("filechooser");
            await box.click();
            await (await chooser).setFiles({
              name: "test.png", mimeType: "image/png", buffer: uploadBytes,
            });
            await page.locator(`a[href="/api/assets/${String(index + 1).repeat(24)}"]`).first().waitFor();
          }
          await page.getByRole("button", { name: "Remove Proof of identity" }).click();
          await box.getByText("Upload document").waitFor();
        }
        if (scenario.path === "/driver/apply" && !scenario.userId) {
          const form = page.locator(".driver-start-card");
          await form.locator('input[name="licenceAnswer"][value="yes"]').check();
          await form.locator('input[name="vanAnswer"][value="yes"]').check();
          await form.locator("button.btn-primary").click();
          await page.waitForFunction(() => {
            const fields = document.querySelectorAll(
              '.driver-start-card [name="vehicleMakeModel"], .driver-start-card [role="combobox"][aria-label="What size is your van?"]',
            );
            return fields.length === 2 && Array.from(fields).every(
              (field) => getComputedStyle(field).borderTopColor === "rgb(180, 35, 24)",
            );
          });
          await form.getByText("Choose your van size.", { exact: true }).waitFor();
          await form.getByRole("combobox", {name:"What size is your van?"}).click();
          await page.getByRole("option", {name:"Medium van", exact:true}).click();
          if (await form.locator('[name="vanSize"]').inputValue() !== "Medium van")
            throw Error("Van size was not included in the form");
          await form.getByText("Choose your van size.", { exact: true })
            .waitFor({ state: "hidden" });
        }
        if (["/login", "/register", "/driver/login"].includes(scenario.path)) {
          const form = page.locator("form.access-card");
          const password = form.locator('input[type="password"]');
          await password.fill("test-password-only");
          await form
            .getByRole("button", { name: "Show password", exact: true })
            .click();
          if (
            (await form
              .locator('.access-password input[type="text"]')
              .count()) === 0
          )
            throw Error("Password visibility control did not work");
          await form
            .getByRole("button", { name: "Hide password", exact: true })
            .click();
          if (scenario.path !== "/register") {
            const driver = scenario.path === "/driver/login";
            await page.route(
              driver ? "**/api/driver/login" : "**/api/auth/login",
              (route) =>
                route.fulfill({
                  status: 401,
                  json: { error: "Check your email and password." },
                }),
            );
            await form
              .locator('input[type="email"]')
              .fill("viewer@example.test");
            await form
              .getByRole("button", {
                name: driver ? "Sign in as a driver" : "Log in",
                exact: true,
              })
              .click();
            await form
              .getByRole("alert")
              .filter({ hasText: "Check your email and password." })
              .waitFor();
            if (driver) {
              await page.locator(".access-email-card summary").click();
              await page
                .getByRole("button", { name: "Email me an access link" })
                .waitFor();
            }
          }
        }
        if (selectionPricePage) {
          await page
            .getByRole("status", { name: "Loading price", exact: true })
            .first()
            .waitFor();
          const cards = page.locator(
            scenario.path === "/book/load" ? ".load-card" : ".item-card",
          );
          if (!(await cards.count()))
            throw Error("Selection cards disappeared during price loading");
          await page.screenshot({
            path: resolve(
              output,
              `${width}-${scenario.path.replace(/[^a-z0-9]/gi, "_")}-price-loading.png`,
            ),
          });
          releaseInitialPrices();
        }
        if (pricePage) {
          if (!selectionPricePage) {
            await page.getByText("+£20.00", { exact: true }).waitFor();
            await page.getByText("+£15.00", { exact: true }).waitFor();
          }
          await page
            .getByText(/£123\.45/)
            .first()
            .waitFor();
          displayedPrice = 23456;
          await page.evaluate(() => window.dispatchEvent(new Event("focus")));
          await page
            .getByText(/£234\.56/)
            .first()
            .waitFor();
          if (await page.getByText(/£123\.45/).count())
            throw Error("Outdated price remained after refreshing");
        }
        if (selectionPricePage) {
          failPrices = true;
          await page.evaluate(() => window.dispatchEvent(new Event("focus")));
          await page
            .getByRole("alert")
            .filter({ hasText: "Prices are temporarily unavailable" })
            .waitFor();
          if (
            !(await page
              .locator(
                scenario.path === "/book/load" ? ".load-card" : ".item-card",
              )
              .count())
          )
            throw Error("Cards disappeared after price lookup failed");
          if (await page.getByText(/£234\.56/).count())
            throw Error("Old prices remained after lookup failed");
          await page.screenshot({
            path: resolve(
              output,
              `${width}-${scenario.path.replace(/[^a-z0-9]/gi, "_")}-price-unavailable.png`,
            ),
          });
          failPrices = false;
          await page
            .getByRole("button", { name: "Try again", exact: true })
            .click();
          await page
            .getByText(/£234\.56/)
            .first()
            .waitFor();
        }
        if (addressPage) {
          const email = page.locator("#quote-email");
          await email.fill("not-an-email");
          if (await email.getAttribute("aria-invalid"))
            throw Error("Email error displayed before leaving the input");
          await email.blur();
          await page.getByText(/Enter an email address, for example/).waitFor();
          if (scenario.path === "/book/details") {
            await page.getByRole("button", { name: "Next", exact: true }).click();
            if (!(await email.isVisible())) throw Error("Invalid contact advanced to the next step");
          }
          await email.fill("customer@example.test");
          await page.getByText(/Enter an email address, for example/).waitFor({ state: "hidden" });
          const phone = page.locator("#quote-phone");
          const prefix = page.locator("#quote-phone-prefix");
          await prefix.waitFor();
          if (!/🇬🇧[\s\S]*\+44/.test(await prefix.innerText()) || (await phone.boundingBox())!.width < 130)
            throw Error("UK flag, prefix or phone input missing or clipped");
          await phone.fill("123");
          await phone.blur();
          await page.getByText(/Enter a valid UK phone number/).waitFor();
          if (await page.getByRole("combobox",{name:"Phone country code"}).count()) throw Error("International phone picker still present");
          await phone.fill("+1 213 373 4253");
          await phone.blur();
          await page.getByText(/Enter a valid UK phone number/).waitFor();
          if (await phone.evaluate((input:HTMLInputElement)=>input.validity.valid)) throw Error("Foreign phone number accepted");
          await phone.fill("07123 456789");
          await page.getByText(/Enter a valid UK phone number/).waitFor({ state: "hidden" });
          if (scenario.path === "/book/details") {
            const next = page.getByRole("button", { name: "Next", exact: true });
            await next.click();
            const dialog = page.getByRole("dialog", { name: "Sign in to continue" });
            await dialog.waitFor();
            if ((await dialog.locator("#customer-email").inputValue()) !== customer.email)
              throw Error("Sign-in did not preserve the booking email");
            await page.screenshot({ path: resolve(output, `${width}-booking-login.png`) });
            await dialog.getByRole("button", {name:"Close sign-in"}).click();
            if (!(await phone.inputValue())) throw Error("Closing sign-in lost the contact");
            await next.click();
            await dialog.locator("#customer-password").fill(customerPassword);
            await dialog.getByRole("button", { name: "Log in & continue" }).click();
            await page.locator("#line1").waitFor();
            await page.locator(".booking-header .member-menu summary").waitFor();
            await page.locator("#step-heading-0").click();
            await next.click();
            await page.locator("#line1").waitFor();
            if (await dialog.isVisible()) throw Error("Already signed-in customer prompted again");
          } else {
            await page.getByRole("button", { name: /Add collection details/ }).click();
          }
          const lookup = page.locator(".address-lookup");
          const street = page.locator(
            scenario.path === "/book/details" ? "#line1" : "#quote-street",
          );
          const city = page.locator(
            scenario.path === "/book/details" ? "#city" : "#quote-city",
          );
          await street.fill("10 Example Street");
          await lookup
            .getByRole("button", { name: "Find area", exact: true })
            .click();
          await lookup.getByRole("status").waitFor();
          if (
            (await street.inputValue()) !== "10 Example Street" ||
            (await city.inputValue()) !== "Westminster"
          )
            throw Error(
              "Postcode lookup did not fill area or overwrote manual street",
            );
          await page.screenshot({
            path: resolve(
              output,
              `${width}-${scenario.path.replace(/[^a-z0-9]/gi, "_")}-address-filled.png`,
            ),
          });
          const postcode = lookup.getByRole("textbox", {
            name: "UK postcode",
            exact: true,
          });
          await postcode.fill("M11AE");
          if ((await street.inputValue()) || (await city.inputValue()))
            throw Error("Changing postcode retained the previous address");
          await lookup
            .getByRole("button", { name: "Find area", exact: true })
            .click();
          await lookup.getByRole("status").waitFor();
          if ((await city.inputValue()) !== "Manchester")
            throw Error("Address lookup failed for a postcode outside London");
          await postcode.fill("B11BB");
          await lookup
            .getByRole("button", { name: "Find area", exact: true })
            .click();
          await lookup.getByRole("alert").waitFor();
          await lookup
            .getByRole("button", {
              name: "Enter address manually",
              exact: true,
            })
            .click();
          if (
            !(await street.evaluate(
              (element) => element === document.activeElement,
            ))
          )
            throw Error("Manual address entry did not receive focus");
          await street.fill("100 Manual Road");
          await city.fill("Birmingham");
          if (scenario.path === "/book/details") {
            await page.getByRole("button", { name: "Next", exact: true }).click();
            const summary = page.locator(".quote-summary");
            for (const amount of [20, 15, handlingPrice]) {
              const fee = `+£${amount.toFixed(2)}`;
              await page.locator(".quote-checkbox").filter({ hasText: fee }).getByRole("checkbox").check();
              await summary.getByText(fee, { exact: true }).waitFor();
            }
            await summary.getByText(`£${(35 + handlingPrice).toFixed(2)}`, { exact: true }).waitFor();
            await page.getByRole("link", { name: /Request a specialist assessment/ }).waitFor();
            await page.getByRole("checkbox", { name: /specialist handling/ }).uncheck();
            await summary.getByText("£35.00", { exact: true }).waitFor();
            if (await summary.getByText(/Specialist handling/i).count())
              throw Error("Removed handling charge stayed in the summary");
          }
        }
        if (scenario.path.startsWith("/admin")) {
          await page.locator(".admin-workspace").waitFor().catch(() => {
            throw Error("Admin layout failed at " + scenario.path + " " + width + "px " + errors.join(", "));
          });
          if (/^\/admin\/(jobs|quotes|drivers)\//.test(scenario.path)){
            await page.locator(".record-header .admin-status").first().waitFor();
            await page.locator(".record-facts").first().waitFor();
          }
          if (tablePage || ["/admin/jobs","/admin/quotes","/admin/drivers","/admin/notifications"].includes(scenario.path)) {
            const summary = page.locator(".admin-table-summary").first();
            await summary.waitFor();
            const bounds = await summary.boundingBox();
            if (!bounds || bounds.x<0 || bounds.x+bounds.width>width+1) throw Error("Summary overflows at "+scenario.path);
          }
          if (scenario.path === "/admin/reports") {
            const totals=page.locator(".payment-report .admin-table-summary dd");
            await totals.first().waitFor();
            if(await totals.first().innerText()!=="£120.00")throw Error("Pending bookings included in paid total");
            const toggle=page.locator(".report-toggle");
            if(width<=760){
              if(await page.locator("#report-options").isVisible())throw Error("Filters should start closed");
              await toggle.click();
            }
            await page.getByRole("link",{name:"Last 7 days",exact:true}).click();
            await page.waitForURL(/reports.*from=\d/);
            await page.locator(".payment-plot button").nth(6).waitFor();
            await page.locator(".payment-plot button").first().click();
            if (await page.locator(".payment-plot button").count()!==7) throw Error("Payment trend has gaps");
            await page.getByRole("link",{name:"UI-TEST-JOB",exact:true}).waitFor();
            const tabs=page.getByRole("navigation",{name:"Report type"});
            for (const [name,record] of [["Jobs","UI-TEST-JOB"],["Quotes","UI-TEST-QUOTE"],["Drivers","Applicant awaiting review"],["Assignments",""]]){
              await tabs.getByRole("link",{name,exact:true}).click();
              await page.locator('.report-toolbar a[aria-current="page"]').filter({hasText:name}).waitFor();
              if(record) await page.locator(".payment-report table").getByText(record,{exact:true}).first().waitFor();
              const link=page.getByRole("link",{name:"Download CSV"});
              const href=await link.getAttribute("href");
              if(!href?.includes("report="+name.toLowerCase())||!href.match(/from=\d/))throw Error("Lost filter on "+name);
              if(name==="Quotes"){
                const downloaded=page.waitForEvent("download");
                await link.click();
                const file=await downloaded;
                if(!file.suggestedFilename().startsWith("quotes-")||await file.failure())throw Error("Quote download failed");
              }
              if(width<=760){
                if(await toggle.getAttribute("aria-expanded")!=="false"||!(await toggle.innerText()).includes("Last 7 days"))throw Error("Wrong filter summary");
                if(!await tabs.evaluate(el=>el.scrollWidth>el.clientWidth&&el.clientHeight<65))throw Error("Report tabs should slide");
                await toggle.click();
              }
              const apply=await page.locator(".report-controls .btn").boundingBox();
              if(!apply||apply.height>62)throw Error("Report filter button wraps on "+name);
              if(width<=760){
                if(name==="Jobs")await page.screenshot({path:resolve(output,width+"-report-expanded.png")});
                await toggle.click();
                const visible=await tabs.evaluate(el=>{
                  const current=el.querySelector('[aria-current="page"]')!.getBoundingClientRect();
                  const rail=el.getBoundingClientRect();
                  return current.left>=rail.left&&current.right<=rail.right;
                });
                if(!visible)throw Error("Selected tab out of view on "+name);
              }
              if(await page.evaluate(()=>document.body.scrollWidth>window.innerWidth))throw Error("Report overflow "+name);
            }
          }
          if (scenario.path === "/admin/notifications") {
            const queue = page.getByRole("table", {name: "Outgoing email"});
            await queue.getByText("password reset").first().waitFor();
            if ((await queue.innerText()).includes(customer.email) || (await page.content()).includes("/reset-password?token="))
              throw Error("The notification queue exposed private email data");
          }
          if (scenario.path === "/admin/pricing") {
            const prices = page.locator('.data-table[aria-busy="false"] tbody tr');
            await prices.nth(9).waitFor();
            if (await prices.count() !== 10) throw Error("Expected ten prices on page one");
            await page.getByRole("button",{name:"Next", exact:true}).click();
            await page.getByText(/^Page 2 of /).waitFor();
            await prices.first().waitFor();
            const search = page.getByRole("searchbox",{name:"Search Load prices and handling extras"});
            await search.fill("Rubbish clearance");
            await page.waitForTimeout(500);
            await page.getByText(/^Page 2 of /).waitFor();
            await search.press("Enter");
            await page.getByText("Page 1 of 1",{exact:true}).waitFor();
            if ((await page.locator(".admin-table-summary dd").first().innerText())!=="5") throw Error("Search did not update the summary");
            for (const key of ["small", "medium", "large", "xl"]) {
              const row = page.getByRole("row").filter({ has: page.getByRole("cell", { name: key, exact: true }) });
              await row.getByText("Rubbish clearance", { exact: true }).waitFor();
            }
            await page.getByRole("button",{name:"Clear",exact:true}).click();
            await prices.nth(9).waitFor();
          }
          if (queuePage) {
            const queue = page.locator('.queue-table[aria-busy="false"]');
            await queue.getByRole("columnheader", { name: "Customer" }).waitFor();
            await queue.getByRole("rowheader").first().waitFor();
            if(scenario.path !== "/admin/quotes"){
              const search = page.getByRole("searchbox");
              await search.fill("ui-pending");
              await page.waitForTimeout(500);
              if (!await queue.getByText("UI-TEST-JOB",{exact:true}).isVisible())
                throw Error("Typing alone must not change the results");
              await page.getByRole("button",{name:"Search",exact:true}).click();
              await page.getByText("1 record", {exact:true}).waitFor();
              await queue.getByText("UI-PENDING", {exact:true}).waitFor();
              await page.getByRole("button",{name:"Clear",exact:true}).click();
              await queue.getByText("UI-TEST-JOB", {exact:true}).waitFor();
            }
            const filter = page.getByRole("combobox", {name:"Filter by status"});
            await filter.click();
            const quoteTable = scenario.path === "/admin/quotes";
            const expectedOptions = quoteTable ? ["All statuses","Awaiting customer"] : ["All statuses","Pending payment","Confirmed","Completed","Payment · Pending","Payment · Paid","Payment · Failed"];
            await page.getByRole("option").first().waitFor();
            const options = await page.getByRole("option").allTextContents();
            if (options.join("|") !== expectedOptions.join("|")) throw Error("Incorrect status options for "+scenario.path+": "+options);
            if (!quoteTable) {
              await page.getByRole("option",{name:"Payment · Paid",exact:true}).click();
              await page.getByText("1 record",{exact:true}).waitFor();
              await queue.getByText("UI-TEST-JOB",{exact:true}).waitFor();
              await filter.click();
              await page.getByRole("option",{name:"Payment · Failed",exact:true}).click();
              await queue.getByText("No records match this queue.").waitFor();
              await filter.click();
            }
            await page.getByRole("option", {name:quoteTable?"Awaiting customer":"Confirmed", exact:true}).click();
            await page.getByText("1 record", {exact:true}).waitFor();
            await queue.getByText(quoteTable?"UI-TEST-QUOTE":"UI-TEST-JOB",{exact:true}).waitFor();
            await filter.click();
            await page.getByRole("option", {name:"All statuses",exact:true}).click();
            const statuses = queue.locator("tbody tr > td:nth-child(2)");
            await statuses.first().locator(".platform-badge").waitFor();
            if (await statuses.locator(".admin-status").evaluateAll(nodes=>nodes.some(node=>
              getComputedStyle(node,"::before").content!=="none" || getComputedStyle(node).whiteSpace!=="nowrap"
            ))) throw Error("Table status should be dot-free and on one line");
            if(scenario.path==="/admin"){
              const refresh=page.getByRole("button",{name:"Refresh overview"});
              await refresh.waitFor();
              let calls=0;
              page.on("request",request=>{if(request.url().includes("/api/operations?"))calls++});
              await page.evaluate(()=>document.dispatchEvent(new Event("visibilitychange")));
              await page.waitForTimeout(300);
              if(calls) throw Error("Overview reloaded on tab visibility change");
              const updated=page.waitForResponse(response=>response.url().includes("/api/operations?")&&new URL(response.url()).searchParams.get("summary")==="1");
              await refresh.click();
              await updated;
              await page.locator('.overview-refresh[aria-busy="false"]').waitFor();
              if(calls!==1) throw Error("Expected a single overview refresh");
            }
            if (await statuses.locator('a, button, input, select, [role="combobox"], [tabindex], [contenteditable]').count())
              throw Error("Admin status cells must be read-only");
            if (scenario.path !== "/admin/quotes") {
              const colours = await statuses.locator(".admin-status").evaluateAll(nodes=>nodes.map(n=>getComputedStyle(n).backgroundColor));
              if(new Set(colours).size<2) throw Error("Pending and confirmed jobs need different colours");
            }
            const before = page.url();
            await statuses.first().click();
            if (page.url() !== before || await page.getByRole("listbox").count())
              throw Error("Clicking a status must do nothing");
            await page.locator(".table-wrap").first().evaluate(el => el.scrollLeft = 0);
          }
          if (scenario.path === "/admin") {
            await page.locator(".admin-overview-metric").first().waitFor();
            await page.locator('.payment-overview[href="/admin/reports"]').getByText("£120.00",{exact:true}).first().waitFor();
            if ((await page.locator(".admin-overview-metric").count()) !== 4)
              throw Error("Admin overview must show four summary links");
            const destinations = await page
              .locator(".admin-overview-metric")
              .evaluateAll((elements) =>
                elements.map((element) => element.getAttribute("href")),
              );
            if (
              JSON.stringify(destinations) !==
              JSON.stringify([
                "/admin/quotes",
                "/admin/jobs",
                "/admin/drivers",
                "/admin/jobs?status=evidence_submitted",
              ])
            )
              throw Error("Overview links do not link to their related pages");
            if (
              (await page
                .locator('.admin-overview-metric[href="/admin/drivers"] strong')
                .innerText()) !== "1"
            )
              throw Error(
                "Driver application link must count submitted applications and exclude drafts",
              );
          } else if (await page.locator(".admin-overview-metric").count()) {
            throw Error("Overview summary links repeated on a queue page");
          }
          if (
            await page
              .locator(".site-header, .footer, .floating-actions")
              .count()
          )
            throw Error(`Public layout present at ${scenario.path}`);
          if ((await page.locator("h1").count()) !== 1)
            throw Error(`Expected one page heading at ${scenario.path}`);
          const navigation = page.locator(".admin-sidebar nav");
          if ((await navigation.locator("a").count()) !== adminLinks.length)
            throw Error(`Missing sidebar links at ${scenario.path}`);
          if ((await navigation.locator('[aria-current="page"]').count()) !== 1)
            throw Error(`Missing active sidebar link at ${scenario.path}`);
          if (width < 901) {
            const contentWidth = await page
              .locator(".admin-main-column")
              .evaluate((element) => element.getBoundingClientRect().width);
            if (contentWidth !== width)
              throw Error(
                `Admin content does not fill mobile viewport: ${contentWidth}/${width}`,
              );
            await page
              .getByRole("button", { name: "Open admin navigation" })
              .click();
            const mobileNav = page.getByRole("navigation", {
              name: "Mobile admin navigation",
              exact: true,
            });
            await mobileNav.locator("a").last().scrollIntoViewIfNeeded();
            if (
              !(await mobileNav.evaluate(
                (element) =>
                  element.scrollHeight <= element.clientHeight + 1 ||
                  element.scrollTop > 0,
              ))
            )
              throw Error("Mobile sidebar does not scroll");
            await page
              .getByRole("button", { name: "Close navigation" })
              .click();
          }
        }
        const safeName = scenario.path.replace(/[^a-z0-9]/gi, "_");
        if (scenario.path.startsWith("/account")) {
          if (await page.locator("footer.footer").count())
            throw Error("Unexpected account footer");
          if (await page.locator(".customer-area").evaluate(el => el.getBoundingClientRect().bottom < innerHeight-1))
            throw Error("Account background stops above viewport bottom");
          if (["/account", "/account/bookings"].includes(scenario.path)) {
            const resume = page.getByRole("link", { name: "Continue payment" });
            await resume.waitFor();
            if (await page.locator(".customer-booking-row").filter({hasText:"UI-TEST-JOB"}).getByRole("link",{name:"Continue payment"}).count())
              throw Error("Paid booking can be paid twice");
          }
          const menu = page.locator(".member-menu summary");
          await menu.waitFor();
          if (await page.locator(".site-header .login-link").count()) throw Error("Signed-in user saw Log in");
          await page.locator('.account-tabs a[aria-current="page"]').waitFor();
          if (scenario.path === "/account") {
            await page.locator(".customer-booking").getByText("UI-TEST-JOB").waitFor();
            await page.locator(".brand img").evaluate((img: HTMLImageElement) => img.decode());
            await page.screenshot({path:resolve(output,`${width}-overview.png`)});
            await menu.click();
            const panel = page.locator(".member-panel");
            await panel.getByText(customer.name, {exact:true}).waitFor();
            if (!(await panel.evaluate(el => el.getBoundingClientRect().left >= 0 && el.getBoundingClientRect().right <= innerWidth)))
              throw Error("Account menu is cut off");
            await page.screenshot({path:resolve(output,`${width}-account-menu.png`)});
            await page.keyboard.press("Escape");
            await panel.waitFor({state:"hidden"});
            if (width < 951) {
              await page.getByRole("button",{name:"Open navigation",exact:true}).click();
              await page.locator(".drawer-account").getByText(/Signed in as/).waitFor();
              await page.getByRole("button",{name:"Close navigation",exact:true}).click();
              await page.locator(".navigation-drawer").waitFor({state:"hidden"});
            }
          }
        }
        const overflow = await page.evaluate(() => ({
          viewport: innerWidth,
          body: document.documentElement.scrollWidth,
        }));
        if (overflow.body > overflow.viewport + 1) {
          const outside = await page.evaluate(() =>
            Array.from(document.querySelectorAll("body *"))
              .filter(
                (element) =>
                  element.getBoundingClientRect().right > innerWidth + 1,
              )
              .slice(-12)
              .map((element) => ({
                tag: element.tagName,
                class: element.className,
                right: element.getBoundingClientRect().right,
                text: element.textContent?.slice(0, 70),
              })),
          );
          console.log(JSON.stringify(outside));
          throw Error(
            `Horizontal overflow at ${scenario.path}, ${width}px: ${overflow.body}`,
          );
        }
        if (errors.length)
          throw Error(
            `Browser errors at ${scenario.path}: ${errors.join("; ")}`,
          );
        await page.screenshot({
          path: resolve(output, `${width}-${safeName}.png`),
          fullPage: true,
        });
        if (scenario.path === "/book/photo-quote") {
          const code = "012345";
          let verified = false;
          await page.route("**/api/auth/customer-code", async (route) => {
            const data = route.request().postDataJSON();
            if (data.action === "send") {
              await route.fulfill({ json: { challenge: "a".repeat(64) } });
            } else if (data.code !== code) {
              await route.fulfill({ status: 422, json: { error: "Incorrect test code." } });
            } else {
              verified = data.register && data.name === "New Customer" &&
                data.email === "new@example.test" && data.phone === "+447123456789";
              await route.fulfill({ json: { user: { email: data.email } } });
            }
          });
          await page.route("**/api/quotes", route => route.fulfill({
            json: { trackingUrl: "/quote/preview", reference: "TEST-QUOTE" },
          }));
          await page.locator("#quote-name").fill("New Customer");
          await page.locator("#quote-email").fill("new@example.test");
          await page.locator("#quote-load").fill("Three bags of garden waste");
          await page.locator(".request-consent input").check();
          await page.locator(".request-submit").click();
          const dialog = page.getByRole("dialog");
          await dialog.getByRole("button", { name: "Email me a code" }).click();
          const input = dialog.locator("#customer-code");
          await input.waitFor();
          await page.screenshot({path:resolve(output, `${width}-booking-code.png`)});
          await input.fill("999999");
          const verify = dialog.getByRole("button", { name: "Verify & continue" });
          await verify.click();
          await dialog.getByText("Incorrect test code.").waitFor();
          await input.fill(code);
          const sent = page.waitForRequest(origin + "/api/quotes");
          await verify.click();
          const submission = (await sent).postDataJSON();
          if (!verified || submission.address.line1 !== "100 Manual Road" ||
            submission.notes !== "Three bags of garden waste" || submission.email !== "new@example.test")
            throw Error("Verification did not preserve the quote and contact details");
        }
        if (tablePage && scenario.path !== "/admin/customers") {
          await page
            .getByRole("button", { name: "Add record", exact: true })
            .click();
          const create = page.getByRole("dialog", {
            name: "Add record",
            exact: true,
          });
          await create.waitFor();
          const bounds = await create.boundingBox();
          if (!bounds || bounds.x < 0 || bounds.x + bounds.width > width)
            throw Error("Create modal overflows the viewport");
          if (scenario.path === "/admin/slots") {
            await create
              .getByRole("combobox", {
                name: "Schedule group (optional)",
                exact: true,
              })
              .click();
            await create
              .getByRole("option", { name: "UI modal area", exact: true })
              .click();
          } else if (scenario.path === "/admin/pricing") {
            await create
              .getByRole("combobox", { name: "Load key", exact: true })
              .click();
            await create
              .locator('[role="option"]:not([aria-disabled="true"])')
              .first()
              .click();
            if (
              !(await create
                .getByRole("textbox", { name: "Load title", exact: true })
                .inputValue())
            )
              throw Error("Load selection did not prefill the title");
          }
          const boolean = create.getByRole("combobox", {
            name: scenario.path === "/admin/content" ? "Published" : "Active",
            exact: true,
          });
          await boolean.click();
          await create.getByRole("option", { name: "No", exact: true }).click();
          await boolean.click();
          await page.keyboard.press("Escape");
          if (!(await create.isVisible()))
            throw Error("Closing a dropdown closed the create modal");
          await page.screenshot({
            path: resolve(output, `${width}-${safeName}-create.png`),
          });
          const textInput = create.locator('input[type="text"]').first();
          if (await textInput.count())
            await textInput.fill("Discarded changes");
          await create
            .getByRole("button", { name: "Cancel", exact: true })
            .click();
          await create.waitFor({ state: "hidden" });
          await page
            .getByRole("button", { name: "Add record", exact: true })
            .click();
          await create.waitFor();
          if ((await textInput.count()) && (await textInput.inputValue()))
            throw Error("Canceled create form did not reset");
          await page.keyboard.press("Escape");
          await create.waitFor({ state: "hidden" });
        }
        if (width === 1440 && scenario.path === "/admin/content") {
          await page
            .getByRole("button", { name: "Add record", exact: true })
            .click();
          await page
            .getByLabel("URL slug", { exact: true })
            .fill("ui-image-article");
          await page
            .getByLabel("Article title", { exact: true })
            .fill("Article with an uploaded image");
          await page
            .getByLabel("Article text", { exact: true })
            .fill("An article created with an image picked from a file.");
          await page
            .getByLabel("Choose image file", { exact: true })
            .setInputFiles({
              name: "picked.png",
              mimeType: "image/png",
              buffer: uploadBytes,
            });
          await page
            .locator(`.admin-image-input img[src="${uploadedImage}"]`)
            .waitFor();
          const created = page.waitForResponse(
            (result) =>
              result.url().endsWith("/api/admin/collections") &&
              result.request().method() === "POST",
          );
          await page
            .getByRole("button", { name: "Create record", exact: true })
            .click();
          if (!(await created).ok())
            throw Error("Could not create a record with an uploaded image");
          await page
            .getByRole("cell", {
              name: "Article with an uploaded image",
              exact: true,
            })
            .waitFor();
        }
        if (
          [
            "/admin/catalog",
            "/admin/slots",
            "/admin/areas",
            "/admin/content",
            "/admin/customers",
          ].includes(scenario.path)
        ) {
          await page
            .getByRole("button", { name: "View", exact: true })
            .first()
            .click();
          const modal = page.getByRole("dialog");
          await modal
            .getByRole("heading", { name: "Record details", exact: true })
            .waitFor();
          const fits = await modal.evaluate((element) => {
            const bounds = element.getBoundingClientRect();
            return (
              bounds.left >= 0 &&
              bounds.right <= innerWidth &&
              element.scrollWidth <= element.clientWidth + 1
            );
          });
          if (!fits)
            throw Error(
              `Record modal overflows at ${scenario.path}, ${width}px`,
            );
          await page.screenshot({
            path: resolve(output, `${width}-${safeName}-view.png`),
          });
          if (scenario.path === "/admin/customers") {
            if (
              await modal
                .getByRole("button", { name: "Edit record", exact: true })
                .count()
            )
              throw Error("Read-only users have an edit action");
            await page.keyboard.press("Escape");
          } else {
            await modal
              .getByRole("button", { name: "Edit record", exact: true })
              .click();
            await modal
              .getByRole("heading", { name: "Edit record", exact: true })
              .waitFor();
            await page.screenshot({
              path: resolve(output, `${width}-${safeName}-edit.png`),
            });
            if (width === 1440) {
              if (scenario.path === "/admin/catalog") {
                const imageInput = modal.getByLabel("Choose image file", {
                  exact: true,
                });
                await imageInput.setInputFiles({
                  name: "invalid.txt",
                  mimeType: "text/plain",
                  buffer: Buffer.from("not an image"),
                });
                await modal.getByRole("alert").waitFor();
                await imageInput.setInputFiles({
                  name: "picked.png",
                  mimeType: "image/png",
                  buffer: uploadBytes,
                });
                await modal.locator(`img[src="${uploadedImage}"]`).waitFor();
                await modal
                  .locator(".admin-image-loading-status")
                  .waitFor({ state: "hidden" });
                if (
                  !(await modal
                    .locator(`img[src="${uploadedImage}"]`)
                    .evaluate(
                      (element) =>
                        (element as HTMLImageElement).naturalWidth > 0,
                    ))
                )
                  throw Error("Uploaded image could not be displayed");
                await modal
                  .getByLabel("Item name", { exact: true })
                  .fill("Updated modal item");
                await modal
                  .getByLabel("Price (£)", { exact: true })
                  .fill("64.00");
                await modal
                  .getByRole("checkbox", { name: /^Active/ })
                  .uncheck();
              } else if (scenario.path === "/admin/areas") {
                await modal
                  .getByLabel("Outward postcodes, as a JSON list", {
                    exact: true,
                  })
                  .fill("invalid JSON");
                await modal
                  .getByRole("button", { name: "Save changes", exact: true })
                  .click();
                await modal.getByRole("alert").waitFor();
                await modal
                  .getByLabel("Outward postcodes, as a JSON list", {
                    exact: true,
                  })
                  .fill('["E1", "E2"]');
              } else if (scenario.path === "/admin/slots") {
                if (
                  !(await modal
                    .getByLabel("Start (your local time)", { exact: true })
                    .isDisabled())
                )
                  throw Error("Reserved slot dates must be locked");
                await modal
                  .getByLabel("Collection capacity", { exact: true })
                  .fill("4");
              } else {
                await modal
                  .getByLabel("Article text", { exact: true })
                  .fill("Updated full article text through the record modal.");
              }
              const response = page.waitForResponse(
                (result) =>
                  result.url().endsWith("/api/admin/record") &&
                  result.request().method() === "PATCH",
              );
              await modal
                .getByRole("button", { name: "Save changes", exact: true })
                .click();
              const saved = await response;
              if (!saved.ok())
                throw Error(
                  `Record modal save failed at ${scenario.path}: ${await saved.text()}`,
                );
              await modal.waitFor({ state: "hidden" });
              if (scenario.path === "/admin/catalog")
                await page
                  .getByRole("cell", {
                    name: "Updated modal item",
                    exact: true,
                  })
                  .waitFor();
              if (
                scenario.path === "/admin/catalog" ||
                scenario.path === "/admin/content"
              ) {
                await page
                  .getByRole("button", { name: "View", exact: true })
                  .first()
                  .click();
                await modal.locator(`img[src="${uploadedImage}"]`).waitFor();
                await page.screenshot({
                  path: resolve(
                    output,
                    `${width}-${safeName}-uploaded-image.png`,
                  ),
                });
                await modal
                  .getByRole("button", { name: "Close", exact: true })
                  .click();
              }
              if (
                scenario.path === "/admin/slots" &&
                Object.keys(saved.request().postDataJSON().patch).join(",") !==
                  "capacity"
              )
                throw Error("Unchanged slot fields were resubmitted");
            } else {
              await modal
                .getByRole("button", { name: "Cancel", exact: true })
                .click();
              await modal.waitFor({ state: "hidden" });
            }
            await page
              .getByRole("button", { name: "Edit", exact: true })
              .first()
              .click();
            await modal
              .getByRole("heading", { name: "Edit record", exact: true })
              .waitFor();
            await page.keyboard.press("Escape");
            await modal.waitFor({ state: "hidden" });
          }
        }
        if (["/admin/catalog", "/admin/pricing"].includes(scenario.path)) {
          await page.locator(".table-wrap").evaluate((element) => {
            element.scrollLeft = element.scrollWidth;
          });
          if (scenario.path === "/admin/pricing")
            await page.getByRole("button", {name: "Show handling extras"}).click();
          const priceButton = page.getByRole("button", {
            name: scenario.path === "/admin/pricing" ? "Change price for Specialist handling" : /^Change price for/,
          }).first();
          await priceButton.click();
          const priceModal = page.getByRole("dialog", {
            name: "Change price",
            exact: true,
          });
          await priceModal.waitFor();
          const priceInput = priceModal.getByRole("spinbutton", {
            name: "Price (£)",
            exact: true,
          });
          const previous = await priceInput.inputValue();
          const next = (Number(previous) + 1.25).toFixed(2);
          await priceInput.fill(next);
          await page.screenshot({
            path: resolve(output, `${width}-${safeName}-change-price.png`),
          });
          const changed = page.waitForResponse(
            (response) =>
              response.url().endsWith("/api/admin/record") &&
              response.request().method() === "PATCH",
          );
          await priceModal
            .getByRole("button", { name: "Save price", exact: true })
            .click();
          const saved = await changed;
          if (!saved.ok())
            throw Error(`Price update failed: ${await saved.text()}`);
          const payload = saved.request().postDataJSON();
          if (
            Object.keys(payload.patch).join(",") !== "priceMinor" ||
            payload.patch.priceMinor !== Math.round(Number(next) * 100)
          )
            throw Error("GBP price was not converted to pence correctly");
          await priceModal.waitFor({ state: "hidden" });
          if (scenario.path === "/admin/pricing") handlingPrice = Number(next);
          await priceButton.click();
          if ((await priceInput.inputValue()) !== next)
            throw Error("Saved price did not persist in pounds");
          await priceModal
            .getByRole("button", { name: "Cancel", exact: true })
            .click();
        }
        if (width === 1440 && scenario.path === "/admin") {
          const photoQuotes = page.locator('.admin-overview-metric[href="/admin/quotes"]');
          await photoQuotes.click();
          await page.getByRole("cell", { name: "£138.00", exact: true }).waitFor();
          await page.goBack();
          await photoQuotes.getByText("£138.00 in open quotes", { exact: true }).waitFor();
          if ((await photoQuotes.locator("strong").innerText()) !== "1")
            throw Error("Overview must count a priced photo quote awaiting the customer");
          await page
            .locator('.admin-overview-metric[href="/admin/drivers"]')
            .click();
          await page.waitForURL(origin + "/admin/drivers");
          await page
            .getByRole("heading", { name: "Driver applications", exact: true })
            .waitFor();
          await page.goBack();
          await page
            .locator(
              '.admin-overview-metric[href="/admin/jobs?status=evidence_submitted"]',
            )
            .click();
          await page.waitForURL(
            origin + "/admin/jobs?status=evidence_submitted",
          );
          await page.getByRole("combobox", {name:"Filter by status"})
            .getByText("Evidence submitted", {exact:true}).waitFor();
        }
        if (width === 1440 && scenario.path === "/admin/quotes") {
          await page.getByRole("link", {name:"Open UI-TEST-QUOTE"}).click();
          await page.locator("#quote-action").getByRole("combobox").click();
          await page.getByRole("option", {name:"Decline request"}).click();
          await page.locator("#quote-action").getByRole("combobox").getByText("Decline request").waitFor();
        }
        if (width === 1440 && scenario.path === "/admin/jobs") {
          // Simulate an update while the queue is open, then a successful manual check.
          await Booking.updateOne({ _id: booking._id }, {
            $set: { paymentStatus: "pending", status: "pending_payment" },
          });
          await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
          const check = page.getByRole("row").filter({hasText:"UI-TEST-JOB"}).getByRole("button", { name: "Check Stripe" });
          await check.waitFor();
          await page.route("**/api/payments/verify", async (route) => {
            if (route.request().postDataJSON().bookingId !== String(booking._id))
              throw Error("Payment check used the wrong job");
            await Booking.updateOne({ _id: booking._id }, {
              $set: { paymentStatus: "paid", status: "confirmed" },
            });
            await route.fulfill({ json: { paymentStatus: "paid" } });
          });
          await check.click();
          await page.getByRole("cell", { name: /^paid$/i }).waitFor();
          await page.getByRole("link", {name:"Assign driver", exact:true}).click();
          await page.waitForURL(`${origin}/admin/jobs/${booking._id}?tab=dispatch`);
          await page.getByRole("tab", { name: "Assign driver", selected: true }).waitFor();
          await page.getByRole("button", { name: "Send driver offer" }).waitFor();
          await page.getByRole("combobox", {name:"Waste type"}).click();
          await page.getByRole("option", {name:"Furniture",exact:true}).click();
          if (await page.locator('[name="wasteType"]').inputValue() !== "furniture")
            throw Error("Waste type did not update the load form");
        }
        if(scenario.path==="/admin/operations-settings"&&scenario.role==="admin"){
          await page.getByText(/You have read-only access/).waitFor();
          if(await page.getByRole("button",{name:"Approve policy"}).count())throw Error("Admin can approve policy");
        }
        if(scenario.path==="/admin/operations-settings"&&scenario.role==="superadmin"){
          await page.getByRole("button",{name:"Approve policy"}).waitFor();
          const margin=page.locator('input[name="margin"]');
          await margin.waitFor();
          const saved=await OperationsPolicy.findOne({key:"operations"});
          if(Number(await margin.inputValue())!==(saved?.minimumMarginMinor??1000)/100)throw Error("Wrong margin in owner form");
          if((await page.locator('textarea[name="note"]').inputValue()).length<10)throw Error("Missing approval note");
        }
        if (scenario.path === "/admin/settings") {
          await page.getByRole("link",{name:"Open operational policy",exact:true}).waitFor();
          await page.getByText(/Example only. Replace this number/).waitFor();
          await page.getByText("Draft for owner review",{exact:true}).waitFor();
          if(await page.getByText("Service configuration",{exact:true}).count()) throw Error("Service configuration is visible");
          if(width===1440) await page.getByRole("navigation",{ name:"Admin navigation",exact:true }).getByRole("link",{name:"Settings",exact:true}).waitFor();
          if(await page.getByLabel("Company number",{exact:true}).inputValue()!=="16745107") throw Error("Missing company number");
          if(await page.getByLabel("Waste carrier registration",{exact:true}).inputValue()!=="CBDU604057") throw Error("Missing carrier registration");
          const number = page.getByLabel("Company number",{exact:true});
          const name = page.getByLabel("Registered business name",{exact:true});
          await name.fill("Existing company name");
          await number.clear();
          await page.getByRole("button",{name:"Fill empty fields"}).click();
          if(await number.inputValue()!=="16745107" || await name.inputValue()!=="Existing company name") throw Error("Company prefill lost edits or missed an empty field");
          const policyFields = await page.locator("textarea").evaluateAll(nodes=>nodes.map(node=>(node as HTMLTextAreaElement).value));
          if (policyFields.length!==3||policyFields.some(text=>text.length<100))throw Error("Missing company policy drafts");
        }
        if (width === 1440 && scenario.path === "/admin/settings") {
          const scrolled = await page.evaluate(() => {
            const shell =
              document.querySelector<HTMLElement>(".admin-workspace")!;
            const nav =
              document.querySelector<HTMLElement>(".admin-sidebar-nav")!;
            const view = document.querySelector<HTMLElement>(".admin-view")!;
            const filler = document.createElement("div");
            filler.style.height = "2500px";
            view.append(filler);
            // Ensure both panes have at least 150px of scrollable content.
            const navFiller = document.createElement("div");
            navFiller.style.minHeight = "200px";
            nav.append(navFiller);
            shell.dataset.persistenceCheck = "kept";
            view.scrollTop = 180;
            nav.scrollTop = 150;
            return {
              view: view.scrollTop,
              nav: nav.scrollTop,
              body: document.scrollingElement?.scrollTop,
            };
          });
          if (
            scrolled.view !== 180 ||
            scrolled.nav !== 150 ||
            scrolled.body !== 0
          )
            throw Error(
              `Admin scroll areas are not independent: ${JSON.stringify(scrolled)}`,
            );
          await page
            .getByRole("navigation", { name: "Admin navigation", exact: true })
            .getByRole("link", { name: "Catalog", exact: true })
            .click();
          await page.waitForURL(origin + "/admin/catalog");
          await page
            .getByRole("heading", { name: "Item catalog", exact: true })
            .waitFor();
          const persistent = await page.evaluate(() => ({
            shell:
              document.querySelector<HTMLElement>(".admin-workspace")?.dataset
                .persistenceCheck,
            scroll: document.querySelector(".admin-view")?.scrollTop,
          }));
          if (persistent.shell !== "kept" || persistent.scroll !== 0)
            throw Error(
              "Sidebar was remounted or new page did not start at the top",
            );
        }
        if (scenario.path === "/account/bookings") {
          await page.route("**/api/payments/initialize", route => {
            const body = route.request().postDataJSON();
            if (body.bookingId !== String(pendingBooking._id)) throw Error("Wrong booking resumed");
            return route.fulfill({status: 503, json:{error:"Temporary checkout error"}});
          });
          await page.getByRole("link", {name:"Continue payment"}).click();
          await page.getByRole("heading",{name:"Review & pay"}).waitFor();
          if (await page.getByLabel("Full name").inputValue() !== "Saved Customer" ||
              !(await page.getByLabel("Collection address").inputValue()).includes("10 Saved Road") ||
              await page.getByLabel("Phone number").inputValue() !== "07123 456789")
            throw Error("Pending details not filled");
          await page.getByRole("checkbox").check();
          await page.evaluate(() => window.scrollTo({top:0,behavior:"instant"}));
          await page.screenshot({path:resolve(output,`${width}-resume.png`),fullPage:true});
          await page.getByRole("button",{name:"Continue to secure payment"}).click();
          await page.getByText("Temporary checkout error").waitFor();
          if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1))
            throw Error("Booking details exceeded the screen width");
          await page.locator('.account-tabs a[href="/account/bookings"]').click();
          await page.getByRole("link",{name:"Rebook with saved details"}).click();
          await page.getByRole("button",{name:"Continue with saved details"}).click();
          await page.waitForURL(origin+"/book/details");
          const draft=await page.evaluate(()=>JSON.parse(localStorage.getItem("wwp_draft")!));
          if (draft.contact.name!=="Saved Customer" || draft.address.notes!=="Side gate" ||
              draft.items[0].qty!==2 || !draft.longCarry || draft.holdId || draft.slotId)
            throw Error("Expired booking details were not restored correctly");
        }
        if (scenario.path === "/account") {
          await page.locator(".member-menu summary").click();
          await page.locator(".member-panel").getByRole("button", {name:"Log out"}).click();
          await page.waitForURL(origin+"/");
          await page.locator(".site-header .login-link").waitFor();
        }
        checks++;
        await context.close();
      }
    }
    console.log(
      `Browser checks passed: ${checks} page/viewport combinations. Screenshots: ${output}`,
    );
  } finally {
    await browser?.close();
    if (server && server.exitCode === null && server.signalCode === null) {
      const stopped = once(server, "exit");
      if (server.kill("SIGTERM")) await stopped;
    }
    if (testApp) await rm(testApp, { recursive: true, force: true });
    await mongoose.disconnect();
    await replica.stop();
  }
}
main().catch((error) => {
  console.error(error instanceof Error ? error.message : "UI check failed");
  process.exitCode = 1;
});
