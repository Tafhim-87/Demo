import './style.css';
import type {Metadata} from 'next';
export const metadata:Metadata={title:'IIOI | Islamic Learning Institute',description:'International Islamic Open Institute learning platform'};
export default function Layout({children}:{children:React.ReactNode}){return <html lang="bn"><body>{children}</body></html>}
