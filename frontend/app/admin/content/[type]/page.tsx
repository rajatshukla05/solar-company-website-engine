import { notFound } from 'next/navigation';
import { Collection } from '@/components/admin/collection';
export default async function Content({params}:{params:Promise<{type:string}>}){
  const {type}=await params;
  if(!['projects','posts','faqs','testimonials'].includes(type))notFound();
  return <Collection type={type}/>
}
