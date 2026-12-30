import type {Metadata} from "next";
import {notFound} from "next/navigation";
import {isLocale} from "@/i18n/config";
import FlowerRush from "@/components/ivory/FlowerRush";
export const metadata:Metadata={title:"Ivory Flower Rush · Sisters Flowers",robots:{index:false,follow:false},referrer:"no-referrer"};
export default async function FlowerRushPage({params}:PageProps<"/[locale]/ivory-flower-rush">){const {locale}=await params;if(!isLocale(locale))notFound();return <FlowerRush locale={locale}/>;}
