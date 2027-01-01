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

function HarbourTableConcept() {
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

      <div id="ht-main">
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
      </div>

      <footer className="ht-footer">
        <a className="ht-brand ht-footer-brand" href="#ht-home"><span className="ht-brand-mark" aria-hidden="true">H</span><span><strong>HARBOUR TABLE</strong><small>FICTIONAL CONCEPT</small></span></a>
        <p>Created as an internal Brandwala Digital Studio demonstration.</p>
        <a href="#ht-home" className="ht-back-top">Back to top ↑</a>
      </footer>
    </div>
  );
}


function AltoInteriorsConcept() {
  const [notice, setNotice] = useState(false);

  return (
    <div className="ac-demo">
      <a className="ac-skip" href="#ac-main">Skip to studio content</a>
      <div className="ac-banner">Concept demo · ALTO & CO. is a fictional interiors studio</div>
      <header className="ac-header" id="ac-home">
        <a className="ac-brand" href="#ac-home" aria-label="Alto and Company home">
          <span className="ac-brand-mark">A<span>.</span></span>
          <span><strong>ALTO & CO.</strong><small>INTERIORS · KARACHI CONCEPT</small></span>
        </a>
        <nav className="ac-nav" aria-label="Studio navigation">
          <a href="#ac-work">Selected work</a>
          <a href="#ac-services">Services</a>
          <a href="#ac-studio">The studio</a>
        </nav>
        <a className="ac-header-link" href="#ac-enquire">Start a project <span aria-hidden="true">↗</span></a>
      </header>

      <div id="ac-main">
        <section className="ac-hero" aria-labelledby="ac-hero-title">
          <div className="ac-hero-copy">
            <span className="ac-eyebrow"><i /> SPACES WITH A SENSE OF SOUL</span>
            <h1 id="ac-hero-title">A more thoughtful<br /><em>kind of living.</em></h1>
            <p>Interiors shaped around the people who use them. Considered materials, natural light and details that feel like home.</p>
            <div className="ac-hero-actions">
              <a className="ac-button ac-button-dark" href="#ac-work">Explore selected work <span aria-hidden="true">↓</span></a>
              <a className="ac-text-link" href="#ac-studio">Meet the studio</a>
            </div>
            <div className="ac-hero-note"><span>01</span> A fictional portfolio concept with illustrative projects.</div>
          </div>
          <div className="ac-hero-art" role="img" aria-label="Illustration of a calm living room with a large window, sofa, side table and indoor plant">
            <div className="ac-room">
              <div className="ac-room-window"><i /></div>
              <div className="ac-room-sunlight" />
              <div className="ac-room-artwork"><i /></div>
              <div className="ac-room-sofa"><i /><b /></div>
              <div className="ac-room-side-table"><i /></div>
              <div className="ac-room-lamp"><i /></div>
              <div className="ac-room-plant"><i /><b /></div>
              <div className="ac-room-rug" />
            </div>
            <span className="ac-art-label">FORM · MATERIAL · LIGHT</span>
          </div>
        </section>

        <section className="ac-manifesto" aria-label="Studio point of view">
          <span>DESIGNED AROUND YOU</span>
          <p>Good design is not about filling a room. It is about making space for the life that happens in it.</p>
          <span>02 / OUR APPROACH</span>
        </section>

        <section className="ac-work" id="ac-work" aria-labelledby="ac-work-title">
          <div className="ac-section-heading">
            <div><span className="ac-eyebrow">A FEW IDEAS, BEAUTIFULLY MADE</span><h2 id="ac-work-title">Selected work<span>.</span></h2></div>
            <p>Fictional project concepts created to show how a studio could present its portfolio. No client work is being claimed.</p>
          </div>
          <div className="ac-work-grid">
            <article className="ac-project">
              <div className="ac-project-art ac-project-residence" role="img" aria-label="Illustration of a warm neutral living room concept"><span /><i /><b /></div>
              <div className="ac-project-meta"><span>01 / RESIDENTIAL</span><span>CONCEPT PROJECT</span></div>
              <h3>The Sunday Residence</h3>
              <p>A calm family home with tactile finishes and room to gather.</p>
            </article>
            <article className="ac-project">
              <div className="ac-project-art ac-project-courtyard" role="img" aria-label="Illustration of an indoor courtyard with greenery and an arched doorway"><span /><i /><b /></div>
              <div className="ac-project-meta"><span>02 / RENOVATION</span><span>CONCEPT PROJECT</span></div>
              <h3>Courtyard House</h3>
              <p>A brighter rhythm for an existing home, centred on light and greenery.</p>
            </article>
            <article className="ac-project">
              <div className="ac-project-art ac-project-workspace" role="img" aria-label="Illustration of a refined small workspace with a desk and pendant lamp"><span /><i /><b /></div>
              <div className="ac-project-meta"><span>03 / WORKSPACE</span><span>CONCEPT PROJECT</span></div>
              <h3>Studio on the Corner</h3>
              <p>A welcoming work setting with clear zones and a softer edge.</p>
            </article>
          </div>
        </section>

        <section className="ac-services" id="ac-services" aria-labelledby="ac-services-title">
          <div className="ac-services-intro">
            <span className="ac-eyebrow">WHAT WE CAN HELP WITH</span>
            <h2 id="ac-services-title">From first sketch<br />to final detail.</h2>
            <p>A simple service overview helps visitors understand what a business offers before they make an enquiry.</p>
          </div>
          <div className="ac-service-list">
            <article><span>01</span><div><h3>Residential interiors</h3><p>Room planning, materials, finishes and furnishing direction for considered everyday living.</p></div><b aria-hidden="true">↗</b></article>
            <article><span>02</span><div><h3>Renovation planning</h3><p>A clear design direction for refreshing existing spaces with purpose and character.</p></div><b aria-hidden="true">↗</b></article>
            <article><span>03</span><div><h3>Work & hospitality spaces</h3><p>Thoughtful layouts and visual identity for places where people meet, work and stay.</p></div><b aria-hidden="true">↗</b></article>
          </div>
        </section>

        <section className="ac-studio" id="ac-studio" aria-labelledby="ac-studio-title">
          <div className="ac-studio-art" role="img" aria-label="Decorative abstract arrangement of material swatches and architectural shapes">
            <span className="ac-swatch ac-swatch-one" /><span className="ac-swatch ac-swatch-two" /><span className="ac-swatch ac-swatch-three" />
            <b>THE DETAILS<br />MAKE THE SPACE</b>
          </div>
          <div className="ac-studio-copy">
            <span className="ac-eyebrow">A SMALL STUDIO, A PERSONAL PROCESS</span>
            <h2 id="ac-studio-title">Listen closely.<br /><em>Design with intent.</em></h2>
            <p>Every good project begins with understanding how a space should work and how it should feel. This concept site gives a studio room to explain its point of view, show selected work and guide a visitor towards the next step.</p>
            <div className="ac-process">
              <div><span>01</span><strong>Understand</strong><small>Goals, needs and context</small></div>
              <div><span>02</span><strong>Shape</strong><small>Ideas, layout and materials</small></div>
              <div><span>03</span><strong>Refine</strong><small>Details and final direction</small></div>
            </div>
          </div>
        </section>

        <section className="ac-enquire" id="ac-enquire" aria-labelledby="ac-enquire-title">
          <div><span className="ac-eyebrow">HAVE A SPACE IN MIND?</span><h2 id="ac-enquire-title">Let's make room<br /><em>for something good.</em></h2></div>
          <div className="ac-enquire-copy">
            <p>In a real project, this area would connect to the owner's approved enquiry channel. This preview stays offline and does not collect details.</p>
            <button className="ac-button ac-button-light" type="button" onClick={() => setNotice(true)}>Preview enquiry <span aria-hidden="true">↗</span></button>
          </div>
          {notice && <div className="ac-notice" role="status"><strong>Demo preview only.</strong> No message was sent and no information was collected. <button type="button" onClick={() => setNotice(false)} aria-label="Dismiss preview notice">Dismiss</button></div>}
        </section>
      </div>

      <footer className="ac-footer">
        <a className="ac-brand ac-footer-brand" href="#ac-home"><span className="ac-brand-mark">A<span>.</span></span><span><strong>ALTO & CO.</strong><small>FICTIONAL CONCEPT</small></span></a>
        <p>Created as an internal Brandwala Digital Studio demonstration.</p>
        <a href="#ac-home">Back to top ↑</a>
      </footer>
    </div>
  );
}

export default function HarbourTableDemo() {
  const [activeDemo, setActiveDemo] = useState<'restaurant' | 'interiors'>('restaurant');

  return (
    <section className="dl-demo-lab" aria-labelledby="dl-title">
      <div className="dl-heading">
        <div><span className="dl-kicker">BRANDWALA · LIVE CONCEPTS</span><h2 id="dl-title">Website Demo Lab</h2><p>Two fictional business concepts showing different ways a website can present a brand, services and visitor information.</p></div>
        <span className="dl-count">02 CONCEPTS</span>
      </div>
      <div className="dl-switcher" role="group" aria-label="Choose a website concept">
        <button type="button" className={activeDemo === 'restaurant' ? 'dl-choice active' : 'dl-choice'} aria-pressed={activeDemo === 'restaurant'} aria-controls="dl-preview" onClick={() => setActiveDemo('restaurant')}>
          <span className="dl-choice-number">01</span><span><strong>Harbour Table</strong><small>Restaurant · food & hospitality</small></span><span className="dl-choice-arrow" aria-hidden="true">↗</span>
        </button>
        <button type="button" className={activeDemo === 'interiors' ? 'dl-choice active' : 'dl-choice'} aria-pressed={activeDemo === 'interiors'} aria-controls="dl-preview" onClick={() => setActiveDemo('interiors')}>
          <span className="dl-choice-number">02</span><span><strong>Alto & Co.</strong><small>Professional services · interiors</small></span><span className="dl-choice-arrow" aria-hidden="true">↗</span>
        </button>
      </div>
      <div id="dl-preview" className="dl-preview" role="region" aria-label={activeDemo === 'restaurant' ? 'Harbour Table restaurant website preview' : 'Alto and Company interiors website preview'}>
        {activeDemo === 'restaurant' ? <HarbourTableConcept /> : <AltoInteriorsConcept />}
      </div>
      <p className="dl-footnote"><strong>Concept previews only.</strong> Names, projects, menus, prices and visit details are fictional placeholders. No contact details are collected and no messages are sent.</p>
    </section>
  );
}
