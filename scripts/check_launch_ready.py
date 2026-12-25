"""Check free-release configuration and local website links (not device certification)."""
from html.parser import HTMLParser
from pathlib import Path
import re
import runpy
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parents[1]


class Links(HTMLParser):
    def __init__(self, text):
        super().__init__()
        self.ids, self.links = set(), []
        self.feed(text)

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if attrs.get('id'):
            self.ids.add(attrs['id'])
        for name in ('href', 'src'):
            if attrs.get(name):
                self.links.append(attrs[name])


def main():
    failures = []
    def check(ok, label):
        print(f"[{'OK' if ok else 'FAIL'}] {label}")
        if not ok:
            failures.append(label)

    version = runpy.run_path(str(ROOT / 'voiceflow_core/version.py'))['APP_VERSION']
    installer = (ROOT / 'VoiceFlow.iss').read_text(encoding='utf-8')
    check(bool(re.search(r'^AppVersion=' + re.escape(version) + r'\s*$', installer, re.MULTILINE)), 'App and installer versions agree')
    check(all((ROOT / name).is_file() for name in ('LICENSE', 'THIRD_PARTY_NOTICES.md')), 'License and third-party notices present')
    active = '\n'.join((ROOT / name).read_text(encoding='utf-8') for name in (
        'app.py', 'dictation_agent.py', 'voiceflow_core/llm.py', 'voiceflow_core/transcription.py',
        'static/js/app.js', 'templates/index.html',
    ))
    check(not any(token in active for token in ('/api/account', 'VoiceFlow Pro', 'voiceflow_key', 'pricing_url')), 'Desktop has no paid activation path')
    check(not (ROOT / 'voiceflow_core/cloud.py').exists(), 'Retired subscription client removed')
    pages = {path.resolve(): Links(path.read_text(encoding='utf-8')) for path in (ROOT / 'docs').glob('*.html')}
    broken = []
    for page, parsed in pages.items():
        for link in parsed.links:
            url = urlsplit(link)
            if url.scheme or url.netloc:
                continue
            target = (page.parent / unquote(url.path)).resolve() if url.path else page
            if target.is_dir():
                target /= 'index.html'
            if not target.is_file() or (url.fragment and target in pages and unquote(url.fragment) not in pages[target].ids):
                broken.append(f'{page.name}: {link}')
    check(not broken, 'Website local pages, anchors and assets resolve')
    for link in broken:
        print('  ' + link)
    home = pages[(ROOT / 'docs/index.html').resolve()]
    downloads = ('VoiceFlow_Setup.exe', 'VoiceFlow_Linux_amd64.deb', 'VoiceFlow_Mac.zip')
    guides = ('windows', 'linux', 'macos')
    check(
        all(any(urlsplit(link).path.endswith('/' + asset) for link in home.links) for asset in downloads)
        and all('help.html#' + platform in home.links for platform in guides),
        'Windows, Linux and Mac downloads have linked setup guides',
    )
    site = '\n'.join(path.read_text(encoding='utf-8') for path in (ROOT / 'docs').glob('*.html'))
    check(not any(token in site for token in ('pricing.html', 'thank-you.html', 'refunds.html', 'VoiceFlow Pro', 'data-checkout')), 'Website has no paid offers or checkout links')
    print('Configuration checks passed. Real Windows, Linux and macOS testing is still required.' if not failures else 'Fix the failed checks before packaging.')
    return int(bool(failures))


if __name__ == '__main__':
    raise SystemExit(main())
