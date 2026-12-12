import Link from "next/link";

export function SiteHeader() {
  return (
    <header className="site-header">
      <div className="container site-header-inner">
        <Link href="/" className="brand-mark">
          <span className="brand-mark-title serif">Fruit Archive</span>
          <span className="brand-mark-sub">과일 아카이브</span>
        </Link>

        <nav className="site-nav" aria-label="주요 메뉴">
          <Link href="/" className="nav-link">
            홈
          </Link>
          <Link href="/fruits" className="nav-link">
            과일 도감
          </Link>
          <Link href="/compare" className="nav-link">
            품종 비교
          </Link>
          <Link href="/new" className="nav-link">
            신상 과일
          </Link>
          <Link href="/calendar" className="nav-link">
            과일 캘린더
          </Link>
          <Link href="/data-lab" className="nav-link-lab">
            Data Lab
          </Link>
        </nav>
      </div>
    </header>
  );
}
