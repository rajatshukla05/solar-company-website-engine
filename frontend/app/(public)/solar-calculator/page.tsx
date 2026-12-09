import Designer from '@/components/designer';
export const metadata={title:'Solar roof designer',description:'Draw a satellite roof plan and estimate rooftop solar capacity, cost and savings.',alternates:{canonical:'/solar-calculator'}};
export default async function Page({searchParams}:{searchParams:Promise<{property?:string}>}){const {property}=await searchParams;return <Designer initialProperty={property==='COMMERCIAL'||property==='INDUSTRIAL'?property:'RESIDENTIAL'}/>}

