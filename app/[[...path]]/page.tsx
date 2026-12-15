import Site from "@/ui/Site";
import { siteMeta } from "@/lib/service";
import { db, flatten } from "@/lib/db";
export const dynamic = "force-dynamic";
export default async function Page({
  params,
}: {
  params: Promise<{ path?: string[] }>;
}) {
  const { path = [] } = await params;
  let home: any[] = [];
  if (!path.length) {
    const { q } = await db();
    home = (
      await q(
        `SELECT id,slug,title,category,open_at,deadline_at,closed,
           jsonb_build_object('cover',data->'cover','fit_intake',data->'fit_intake','source',data->'source','deadline_label',data->'deadline_label','quota',data->'quota','amount_value',data->'amount_value','amount_note',data->'amount_note',
                              'sponsor',data->'sponsor','demo',data->'demo') AS data
         FROM scholarships WHERE publication='PUBLISHED' AND NOT deleted
         ORDER BY published_at DESC,id`,
      )
    )
      .map(flatten)
      .map((s) => JSON.parse(JSON.stringify(s)));
  }
  const meta = path[0] === "admin" ? await siteMeta((await db()).q) : undefined;
  return <Site key={path.join("/")} path={path} home={home} initialMeta={meta} />;
}
