import { useState } from 'react';
import './harbour-table-demo.css';

const menu = [
  { id: 'harbour-breakfast', category: 'Breakfast', name: 'Harbour Breakfast Plate', description: 'Two eggs, grilled tomato, herb potatoes and toasted sourdough.', price: 1250, tag: 'House favourite' },
  { id: 'masala-omelette', category: 'Breakfast', name: 'Karachi Masala Omelette', description: 'Three-egg omelette with green chilli, onion and fresh coriander.', price: 780 },
  { id: 'french-toast', category: 'Breakfast', name: 'Cardamom French Toast', description: 'Golden brioche, cardamom cream and seasonal fruit.', price: 950 },
  { id: 'lemon-chicken', category: 'Mains', name: 'Lemon Herb Chicken', description: 'Grilled chicken, lemon pan sauce and buttered rice.', price: 1850, tag: 'Popular' },
  { id: 'beef-skillet', category: 'Mains', name: 'Old Town Beef Skillet', description: 'Slow-cooked beef, peppers and warm flatbread.', price: 2150 },
  { id: 'coastal-pasta', category: 'Mains', name: 'Coastal Tomato Pasta', description: 'Penne, roasted tomato, garlic and basil.', price: 1650 },
  { id: 'club-sandwich', category: 'Light bites', name: 'Classic Club Sandwich', description: 'Grilled chicken, egg, lettuce and house sauce.', price: 1100 },
  { id: 'crispy-potatoes', category: 'Light bites', name: 'Crispy Harbour Potatoes', description: 'Paprika potatoes with a cool yoghurt dip.', price: 650 },
  { id: 'date-cake', category: 'Desserts', name: 'Warm Date Cake', description: 'Sticky date sponge with vanilla cream.', price: 850 },
  { id: 'pistachio-kulfi', category: 'Desserts', name: 'Pistachio Kulfi', description: 'Traditional slow-churned pistachio ice cream.', price: 550 },
  { id: 'mint-lemonade', category: 'Drinks', name: 'Mint Lemonade', description: 'Fresh lemon, mint and a little sparkle.', price: 420 },
  { id: 'karak-chai', category: 'Drinks', name: 'Harbour Karak Chai', description: 'Slow-brewed tea with warming spices.', price: 280 },
];

const categories = ['All', 'Breakfast', 'Mains', 'Light bites', 'Desserts', 'Drinks'];
const money = (value: number) => 'PKR ' + value.toLocaleString('en-PK');

export default function HarbourTableDemo() {
  const [activeCategory, setActiveCategory] = useState('All');
  const [notice, setNotice] = useState(false);
  const visibleMenu = activeCategory === 'All' ? menu : menu.filter((item) => item.category === activeCategory);

  return (
    <div className="ht-demo">
      <a className="ht-skip" href="#ht-main">Skip to restaurant content</a>
      <div className="ht-demo-banner">Concept demo · Harbour Table is a fictional sample restaurant</div>
      <header className="ht-header" id="ht-home">
        <a className="ht-brand" href="#ht-home" aria-label="Harbour Table home">
          <span className="ht-brand-mark" aria-hidden="true">H</span>
          <span><strong>HARBOUR TABLE</strong><small>KARACHI · FICTIONAL CONCEPT</small></span>
        </a>
        <nav className="ht-nav" aria-label="Restaurant navigation">
          <a href="#ht-menu">Menu</a>
          <a href="#ht-story">Our story</a>
          <a href="#ht-visit">Find us</a>
        </nav>
        <a className="ht-header-cta" href="#ht-menu">Explore menu <span aria-hidden="true">↗</span></a>
      </header>

      <main id="ht-main">
        <section className="ht-hero" aria-labelledby="ht-hero-title">
          <div className="ht-hero-copy">
            <span className="ht-eyebrow"><i /> GOOD FOOD. GOOD COMPANY.</span>
            <h1 id="ht-hero-title">A little taste<br /><em>of the coast.</em></h1>
            <p>A fictional neighbourhood table inspired by Karachi's generous flavours, long lunches and late conversations.</p>
            <div className="ht-hero-actions">
              <a className="ht-button ht-button-dark" href="#ht-menu">Discover the menu <span aria-hidden="true">↓</span></a>
              <a className="ht-text-link" href="#ht-visit">Plan a visit</a>
            </div>
            <div className="ht-hero-note"><span>01</span> A sample restaurant website experience, not a live business.</div>
          </div>
          <div className="ht-hero-art" role="img" aria-label="Decorative illustration of a plated meal, created with shapes for this fictional concept">
            <div className="ht-art-sun" />
            <div className="ht-art-plate"><div className="ht-art-food"><i /><i /><i /><b /></div></div>
            <div className="ht-art-leaf ht-leaf-one" /><div className="ht-art-leaf ht-leaf-two" />
            <span className="ht-art-caption">MADE TO BE SHARED</span>
          </div>
        </section>

        <section className="ht-intro-strip" aria-label="Restaurant highlights">
          <div><span>01 / THE MENU</span><strong>Fresh, familiar, full of flavour</strong></div>
          <div><span>02 / THE FEELING</span><strong>Easygoing from first hello</strong></div>
          <div><span>03 / THE DETAILS</span><strong>Everything in one clear place</strong></div>
        </section>

        <section className="ht-menu-section" id="ht-menu" aria-labelledby="ht-menu-title">
          <div className="ht-section-heading">
            <div><span className="ht-eyebrow">MADE FOR EVERY APPETITE</span><h2 id="ht-menu-title">The menu<span>.</span></h2></div>
            <p>Sample dishes and prices for demonstration only. A real restaurant would approve every item and price before launch.</p>
          </div>
          <div className="ht-category-list" role="group" aria-label="Filter menu by category">
            {categories.map((category) => (
              <button key={category} type="button" className={activeCategory === category ? 'ht-category active' : 'ht-category'} aria-pressed={activeCategory === category} onClick={() => setActiveCategory(category)}>{category}</button>
            ))}
          </div>
          <div className="ht-menu-grid" aria-live="polite">
            {visibleMenu.map((item, index) => (
              <article className="ht-menu-item" key={item.id}>
                <div className="ht-menu-item-top"><span className="ht-menu-number">{String(index + 1).padStart(2, '0')}</span>{item.tag && <span className="ht-menu-tag">{item.tag}</span>}</div>
                <div><span className="ht-menu-category">{item.category}</span><h3>{item.name}</h3><p>{item.description}</p></div>
                <strong className="ht-menu-price">{money(item.price)}</strong>
              </article>
            ))}
          </div>
          <p className="ht-menu-footnote">Please confirm availability and final prices with the restaurant. This fictional demo does not accept orders.</p>
        </section>

        <section className="ht-story-section" id="ht-story" aria-labelledby="ht-story-title">
          <div className="ht-story-art" aria-hidden="true"><span>H</span><small>EST. AS A CONCEPT</small></div>
          <div className="ht-story-copy"><span className="ht-eyebrow">A TABLE WITH ROOM FOR EVERYONE</span><h2 id="ht-story-title">Simple moments.<br /><em>Beautifully served.</em></h2><p>Harbour Table is a fictional restaurant concept created to demonstrate how a local food business could present its menu, story and essential visitor information in one calm, mobile-friendly place.</p><p>In a real project, this section would use the owner's approved story, photographs and brand details.</p><a className="ht-text-link" href="#ht-visit">See the sample details <span aria-hidden="true">↗</span></a></div>
        </section>

        <section className="ht-visit-section" id="ht-visit" aria-labelledby="ht-visit-title">
          <div className="ht-visit-heading"><span className="ht-eyebrow">THE IMPORTANT DETAILS</span><h2 id="ht-visit-title">Come as you are<span>.</span></h2><p>All details below are fictional placeholders. They are not a real address, phone number or opening schedule.</p></div>
          <div className="ht-visit-grid">
            <article><span className="ht-visit-icon" aria-hidden="true">⌖</span><span className="ht-visit-label">LOCATION · DEMO DATA</span><h3>Harbour District, Karachi</h3><p>Illustrative location only — not a real venue or map pin.</p></article>
            <article><span className="ht-visit-icon" aria-hidden="true">◷</span><span className="ht-visit-label">OPENING HOURS · DEMO DATA</span><h3>Daily · 9 AM – 11 PM</h3><p>Sample schedule only. A real business would confirm its hours.</p></article>
            <article><span className="ht-visit-icon" aria-hidden="true">✉</span><span className="ht-visit-label">ENQUIRIES · LOCAL PREVIEW</span><h3>Ask us a question</h3><p>No real contact channel is connected in this concept.</p><button className="ht-button ht-button-outline" type="button" onClick={() => setNotice(true)}>Preview enquiry <span aria-hidden="true">↗</span></button></article>
          </div>
          {notice && <div className="ht-local-notice" role="status"><strong>Demo preview only.</strong> No message was sent and no information was collected. <button type="button" onClick={() => setNotice(false)} aria-label="Dismiss preview notice">Dismiss</button></div>}
        </section>
      </main>

      <footer className="ht-footer">
        <a className="ht-brand ht-footer-brand" href="#ht-home"><span className="ht-brand-mark" aria-hidden="true">H</span><span><strong>HARBOUR TABLE</strong><small>FICTIONAL CONCEPT</small></span></a>
        <p>Created as an internal Brandwala Digital Studio demonstration.</p>
        <a href="#ht-home" className="ht-back-top">Back to top ↑</a>
      </footer>
    </div>
  );
}
