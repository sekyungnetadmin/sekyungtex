import "../globals.css";
import KrTopNav from "./KrTopNav";
import KoFooter from "./KoFooter";
import { ReactNode } from "react";

export const metadata = {
  title: "그물망 제조 | 골프망 · 야구망 · 안전망 · 어망 | 세경네트",
  description:
    "세경네트는 골프연습장용 안전망, 야구 배팅 케이지망, 산업용 안전망 등 다양한 스포츠 네트 제품을 제조 및 공급하는 전문 기업입니다.",
  alternates: {
    canonical: "https://sekyungtex.co.kr/ko",
    languages: {
      en: "https://sekyungtex.co.kr/en",
      ko: "https://sekyungtex.co.kr/ko",
      "x-default": "https://sekyungtex.co.kr/",
    },
},
 

};



export default function KoLayout({ children }: { children: ReactNode }) {
  return (
   <>
        <KrTopNav />
       {children} 
        <KoFooter />
      </>
  );
}