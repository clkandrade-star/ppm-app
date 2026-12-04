import Link from 'next/link';
export default function NotFound() {
  return (<><h1>Not found</h1><p>That record does not exist. <Link href="/">Back to production orders</Link></p></>);
}
