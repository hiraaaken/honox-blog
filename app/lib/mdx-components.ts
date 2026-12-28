import { CodePen } from "@/components/CodePen";
import { DemoSplit } from "@/components/DemoSplit";
import { TypedOmComputed } from "@/islands/TypedOmComputed";
import { TypedOmConvert } from "@/islands/TypedOmConvert";
import { TypedOmFontSize } from "@/islands/TypedOmFontSize";

/** 記事の MDX で import 無しに使えるコンポーネント。記事ページと記事の検査（posts.test.ts）が使う */
export const mdxComponents = {
  CodePen,
  DemoSplit,
  TypedOmFontSize,
  TypedOmConvert,
  TypedOmComputed,
};
