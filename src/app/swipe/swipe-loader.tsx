"use client";

import dynamic from "next/dynamic";
import { Skeleton } from "@/components/ui/skeleton";

// 出題が乱数で決まり、設定もこのブラウザの localStorage から読むので、サーバーでは描画しない
export const SwipeLoader = dynamic(
  () => import("./swipe-client").then((m) => m.SwipeClient),
  { ssr: false, loading: () => <Skeleton className="h-[480px] w-full rounded-2xl" /> },
);
