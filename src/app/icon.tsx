import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const size = { width: 192, height: 192 };
export const contentType = "image/png";

export default async function Icon() {
  const logo = await readFile(
    join(process.cwd(), "public/images/logo-original.png"),
  );
  return new ImageResponse(
    (
      <div
        style={{
          display: "flex",
          width: "100%",
          height: "100%",
          background: "white",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {/* The window shows the recycling mark from the existing wordmark. */}
        <div
          style={{
            display: "flex",
            width: 132,
            height: 156,
            overflow: "hidden",
            position: "relative",
          }}
        >
          <img
            src={`data:image/png;base64,${logo.toString("base64")}`}
            alt=""
            width={402}
            height={219}
            style={{ position: "absolute", left: -29, top: -23 }}
          />
        </div>
      </div>
    ),
    size,
  );
}
