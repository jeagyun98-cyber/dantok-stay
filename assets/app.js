/* =========================================================
   단톡방 숙소픽 (@dantok.stay) — 번호검색 링크 허브
   데이터: data/stays.json  (숙소를 추가하려면 이 파일만 고치면 됩니다)
   ========================================================= */
(function () {
  'use strict';

  var DATA_URL = 'data/stays.json';
  var els = {
    form: document.getElementById('searchForm'),
    input: document.getElementById('q'),
    clear: document.getElementById('clearBtn'),
    status: document.getElementById('statusBar'),
    chips: document.getElementById('chips'),
    results: document.getElementById('results')
  };

  var state = {
    stays: [],
    query: '',
    loading: true
  };

  init();

  /* ---------------- 초기화 ---------------- */

  function init() {
    var initial = readQueryFromURL();
    if (initial) {
      state.query = initial;
      els.input.value = initial;
    }
    syncClearButton();
    bindEvents();
    render();
    loadStays();
  }

  function bindEvents() {
    els.input.addEventListener('input', function () {
      state.query = els.input.value;
      syncClearButton();
      syncURL();
      render();
    });

    els.input.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && els.input.value) {
        e.preventDefault();
        clearQuery();
      }
    });

    els.form.addEventListener('submit', function (e) {
      e.preventDefault();
      state.query = els.input.value;
      syncClearButton();
      syncURL();
      render();
      els.input.blur(); // 모바일 키보드 내리기
    });

    els.clear.addEventListener('click', clearQuery);
  }

  function clearQuery() {
    setQuery('');
    els.input.focus();
  }

  function setQuery(value) {
    state.query = value;
    els.input.value = value;
    syncClearButton();
    syncURL();
    render();
  }

  function syncClearButton() {
    els.clear.hidden = !els.input.value;
  }

  function readQueryFromURL() {
    try {
      var p = new URLSearchParams(window.location.search);
      return (p.get('q') || p.get('n') || '').trim();
    } catch (e) {
      return '';
    }
  }

  function syncURL() {
    try {
      var url = new URL(window.location.href);
      var q = state.query.trim();
      url.searchParams.delete('n');
      if (q) {
        url.searchParams.set('q', q);
      } else {
        url.searchParams.delete('q');
      }
      window.history.replaceState(null, '', url.pathname + url.search + url.hash);
    } catch (e) {
      /* URL 동기화는 편의 기능이라 실패해도 무시 */
    }
  }

  /* ---------------- 데이터 ---------------- */

  function loadStays() {
    fetch(DATA_URL, { cache: 'no-store' })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (data) {
        state.stays = normalizeStays(data && Array.isArray(data.stays) ? data.stays : []);
      })
      .catch(function (err) {
        console.warn('[숙소픽] stays.json을 불러오지 못했습니다.', err);
        state.stays = [];
      })
      .then(function () {
        state.loading = false;
        renderChips();
        render();
      });
  }

  function normalizeStays(list) {
    return list
      .filter(function (s) {
        return s && typeof s === 'object';
      })
      .map(function (s, i) {
        var num = toNumber(s.number);
        return {
          number: num,
          title: text(s.title),
          region: text(s.region),
          summary: text(s.summary || s.description),
          tags: Array.isArray(s.tags)
            ? s.tags.map(text).filter(Boolean)
            : [],
          image: safeHttpUrl(s.image),
          links: Array.isArray(s.links)
            ? s.links.map(normalizeLink).filter(Boolean)
            : [],
          _order: num === null ? 100000 + i : num,
          _index: i
        };
      })
      .filter(function (s) {
        return s.title || s.number !== null;
      })
      .sort(function (a, b) {
        return a._order - b._order || a._index - b._index;
      });
  }

  function normalizeLink(l) {
    if (!l || typeof l !== 'object') return null;
    var url = safeHttpUrl(l.url);
    if (!url) return null;
    return {
      label: text(l.label) || '예약하기',
      url: url,
      type: text(l.type).toLowerCase() || 'other'
    };
  }

  function toNumber(v) {
    if (v === null || v === undefined || v === '') return null;
    var n = Number(v);
    return isFinite(n) && n >= 0 ? Math.floor(n) : null;
  }

  function text(v) {
    return v === null || v === undefined ? '' : String(v).trim();
  }

  function safeHttpUrl(v) {
    if (typeof v !== 'string' || !v.trim()) return '';
    try {
      var url = new URL(v.trim(), window.location.href);
      if (url.protocol !== 'https:' && url.protocol !== 'http:') return '';
      return url.href;
    } catch (e) {
      return '';
    }
  }

  /* ---------------- 검색 ---------------- */

  function norm(v) {
    return text(v)
      .toLowerCase()
      .replace(/[\s\[\](){}<>#·•:：]/g, '');
  }

  function tokenize(q) {
    return text(q).split(/\s+/).map(norm).filter(Boolean);
  }

  // "1", "01", "1호", "1번", "no.1", "번호1" → "1"
  function numberToken(t) {
    var m = t.match(/^(?:no\.?|번호)?0*(\d+)(?:호|번)?$/);
    return m ? String(parseInt(m[1], 10)) : '';
  }

  function matches(stay, tokens) {
    if (!tokens.length) return true;
    var num = stay.number === null ? '' : String(stay.number);
    var hay = norm(
      [
        num,
        stay.title,
        stay.region,
        stay.summary,
        stay.tags.join(' '),
        stay.links.map(function (l) { return l.label; }).join(' ')
      ].join(' ')
    );
    return tokens.every(function (t) {
      var n = numberToken(t);
      if (n) {
        if (num && num === n) return true;
        // "502"처럼 두 자리 이상 숫자는 제목·태그 안의 숫자(D502 등)도 허용
        return n.length >= 2 && hay.indexOf(t) !== -1;
      }
      return hay.indexOf(t) !== -1;
    });
  }

  /* ---------------- 렌더링 ---------------- */

  function render() {
    if (state.loading) {
      els.status.textContent = '';
      els.results.replaceChildren();
      els.results.append(el('div', { class: 'skeleton', 'aria-hidden': 'true' }));
      return;
    }

    var stays = state.stays;
    var tokens = tokenize(state.query);

    if (stays.length === 0) {
      renderComingSoon(tokens);
      updateChips();
      return;
    }

    var filtered = stays.filter(function (s) {
      return matches(s, tokens);
    });

    renderStatus(filtered.length, stays.length, tokens);

    if (filtered.length === 0) {
      els.results.replaceChildren(noResults());
    } else {
      els.results.replaceChildren.apply(els.results, filtered.map(stayCard));
    }
    updateChips();
  }

  function renderStatus(count, total, tokens) {
    els.status.replaceChildren();
    var left = el('span', null);
    if (tokens.length) {
      left.append('검색 결과 ', el('strong', null, count + '곳'), ' / 전체 ' + total + '곳');
    } else {
      left.append('등록된 숙소 ', el('strong', null, total + '곳'));
    }
    els.status.append(left);
  }

  function renderComingSoon(tokens) {
    els.status.textContent = '';
    var frag = document.createDocumentFragment();

    if (tokens.length) {
      var note = el('div', { class: 'searchnote', role: 'status' });
      note.append(
        el('span', null, '‘', el('b', null, state.query.trim()), '’에 해당하는 숙소는 아직 없어요. 곧 올라옵니다.')
      );
      var reset = el('button', { type: 'button' }, '전체 보기');
      reset.addEventListener('click', clearQuery);
      note.append(reset);
      frag.append(note);
    }

    var soon = el('article', { class: 'soon' });
    soon.append(
      el('span', { class: 'soon__badge' }, el('span', { class: 'soon__dot', 'aria-hidden': 'true' }), '1호 숙소 준비 중'),
      el('h2', null, '곧 1호 숙소가 열려요'),
      el(
        'p',
        null,
        '단톡방에서 바로 공유하고 싶은 국내 이색 숙소를 하나씩 직접 확인해서 올리고 있어요. 첫 숙소가 정해지면 이 페이지에 번호와 예약 링크가 올라옵니다.'
      )
    );
    var steps = el('ol', { class: 'steps', 'aria-label': '이용 방법' });
    [
      '인스타 릴스에서 숙소 번호를 확인해요.',
      '위 검색창에 번호를 입력하면 바로 찾아드려요.',
      '예약처 버튼으로 이동해 날짜와 요금을 확인해요.'
    ].forEach(function (line, i) {
      steps.append(el('li', null, el('span', { class: 'steps__n', 'aria-hidden': 'true' }, String(i + 1)), el('span', null, line)));
    });
    soon.append(steps);
    frag.append(soon);

    els.results.replaceChildren(frag);
  }

  function noResults() {
    var box = el('div', { class: 'empty', role: 'status' });
    box.append(el('strong', null, '검색 결과가 없어요'));
    box.append(
      el(
        'p',
        null,
        '‘',
        el('b', null, state.query.trim()),
        '’에 맞는 숙소를 찾지 못했어요. 번호(1, 1호)나 지역·키워드로 다시 검색해 보세요.'
      )
    );
    var btn = el('button', { type: 'button' }, '전체 숙소 보기');
    btn.addEventListener('click', clearQuery);
    box.append(btn);
    return box;
  }

  function stayCard(stay) {
    var card = el('article', { class: 'stay' });

    if (stay.image) {
      var media = el('div', { class: 'stay__media' });
      var img = el('img', {
        src: stay.image,
        alt: stay.title || '숙소 사진',
        loading: 'lazy',
        decoding: 'async'
      });
      img.addEventListener('error', function () {
        media.remove();
      });
      media.append(img);
      card.append(media);
    }

    var body = el('div', { class: 'stay__body' });
    var head = el('div', { class: 'stay__head' });
    if (stay.number !== null) head.append(el('span', { class: 'stay__num' }, '[' + stay.number + ']'));
    if (stay.region) head.append(el('span', { class: 'stay__region' }, stay.region));
    if (head.childNodes.length) body.append(head);

    body.append(el('h2', { class: 'stay__title' }, stay.title || '숙소 ' + (stay.number !== null ? stay.number : '')));
    if (stay.summary) body.append(el('p', { class: 'stay__summary' }, stay.summary));

    if (stay.tags.length) {
      var ul = el('ul', { class: 'stay__tags', 'aria-label': '키워드' });
      stay.tags.forEach(function (t) {
        ul.append(el('li', null, t));
      });
      body.append(ul);
    }

    if (stay.links.length) {
      var hasCoupang = stay.links.some(function (l) { return l.type === 'coupang'; });
      var links = el('div', {
        class: 'stay__links' + (stay.links.length === 1 ? ' stay__links--single' : '')
      });
      stay.links.forEach(function (link, i) {
        var primary = link.type === 'coupang' || (i === 0 && !hasCoupang);
        var a = el(
          'a',
          {
            class: 'link-btn' + (primary ? ' link-btn--primary' : ''),
            href: link.url,
            target: '_blank',
            rel: 'noopener noreferrer sponsored nofollow',
            'aria-label': (stay.title ? stay.title + ' ' : '') + link.label + '에서 보기 (새 창)'
          },
          link.label,
          el('span', { class: 'link-btn__arrow', 'aria-hidden': 'true' }, '↗')
        );
        links.append(a);
      });
      body.append(links);
    } else {
      body.append(el('p', { class: 'stay__nolink' }, '예약 링크 준비 중이에요.'));
    }

    card.append(body);
    return card;
  }

  /* ---------------- 빠른 필터 칩 ---------------- */

  function renderChips() {
    els.chips.replaceChildren();
    if (state.stays.length === 0) {
      els.chips.hidden = true;
      return;
    }

    var items = [];
    var seen = {};
    function add(v) {
      var k = norm(v);
      if (!v || !k || seen[k]) return;
      seen[k] = true;
      items.push(v);
    }

    state.stays.forEach(function (s) {
      if (s.region) add(s.region);
    });

    var tagCount = {};
    state.stays.forEach(function (s) {
      s.tags.forEach(function (t) {
        var k = norm(t);
        if (!k || seen[k]) return;
        tagCount[t] = (tagCount[t] || 0) + 1;
      });
    });
    Object.keys(tagCount)
      .sort(function (a, b) {
        return tagCount[b] - tagCount[a];
      })
      .slice(0, 8)
      .forEach(add);

    items.slice(0, 10).forEach(function (v) {
      var b = el('button', { type: 'button', class: 'chip', 'aria-pressed': 'false' }, v);
      b.dataset.value = v;
      b.addEventListener('click', function () {
        var active = !!norm(state.query) && norm(state.query) === norm(v);
        setQuery(active ? '' : v);
      });
      els.chips.append(b);
    });

    els.chips.hidden = els.chips.childElementCount === 0;
  }

  function updateChips() {
    if (els.chips.hidden) return;
    var q = norm(state.query);
    Array.prototype.forEach.call(els.chips.children, function (chip) {
      var on = !!q && norm(chip.dataset.value) === q;
      chip.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  /* ---------------- DOM 헬퍼 ---------------- */

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v === null || v === undefined || v === false) return;
        if (k === 'class') node.className = v;
        else node.setAttribute(k, v);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      appendChild(node, arguments[i]);
    }
    return node;
  }

  function appendChild(node, child) {
    if (child === null || child === undefined || child === '') return;
    if (Array.isArray(child)) {
      child.forEach(function (c) {
        appendChild(node, c);
      });
      return;
    }
    node.append(child.nodeType ? child : document.createTextNode(String(child)));
  }
})();
