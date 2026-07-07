console.log("✅ Content Script Loaded");
/**
 * LinkedIn Job Scraper - Parser Module
 * Implements fully dynamic semantic DOM traversal.
 */

window.discoverJobContainersAndCards = function() {
  // Locate all job listing links on the page (supports standard search and guest layout paths)
  const anchors = Array.from(document.querySelectorAll('a')).filter(a => {
    const href = a.getAttribute('href') || '';
    return href.includes('/jobs/view/') || href.includes('/jobs/view?') || href.includes('/jobs-guest/jobs/view/');
  });

  if (anchors.length === 0) {
    return { container: null, cards: [] };
  }

  // Map anchors to their nearest listing card item container elements (usually li, div, or data elements)
  const cards = anchors.map(a => {
    return a.closest('li') || a.closest('[data-occludable-job-id]') || a.closest('.job-card-container') || a.parentElement;
  }).filter(Boolean);

  const uniqueCards = [...new Set(cards)];
  let container = null;
  if (uniqueCards.length > 0) {
    container = uniqueCards[0].parentElement;
  }

  return { container, cards: uniqueCards };
};

// Map global methods to use dynamic discovery instead of hardcoded lists
window.getJobCards = function() {
  const selectorsTested = [
    'a[href*="/jobs/view/"]',
    'a[href*="/jobs/view?"]',
    'a[href*="/jobs-guest/jobs/view/"]'
  ];
  
  const discovery = window.discoverJobContainersAndCards();
  console.log(`Cards Found: ${discovery.cards.length}`);
  
  if (discovery.cards.length === 0) {
    console.log('Tested Selectors (Dynamic link matches):');
    selectorsTested.forEach(sel => {
      const count = document.querySelectorAll(sel).length;
      console.log(`Testing selector: "${sel}" -> Found ${count} elements`);
    });
  }
  
  return discovery.cards;
};

window.parseJobCards = function() {
  console.log('parseJobCards executed');
  
  const discovery = window.discoverJobContainersAndCards();
  const cards = discovery.cards;

  console.log(`Cards Found: ${cards.length}`);

  const jobs = cards.map((card, index) => {
    const jobLinkEl = card.querySelector('a[href*="/jobs/view/"], a[href*="/jobs/view?"], a[href*="/jobs-guest/jobs/view/"]');
    
    let link = jobLinkEl ? jobLinkEl.getAttribute('href') : '';
    if (link && link.startsWith('/')) {
      link = `https://www.linkedin.com${link}`;
    } else if (link && link.includes('?')) {
      link = link.split('?')[0];
    }

    // Retrieve details panel content dynamically
    const panel = typeof window.findDetailsPanel === 'function' ? window.findDetailsPanel() : null;
    const description = panel ? panel.innerText.trim() : 'Not Specified';
    console.log(`Description: ${description.substring(0, 100)}`);

    return {
      id: card.getAttribute('data-occludable-job-id') || `job-${index}-${Date.now()}`,
      title: 'Not Specified',
      company: 'Not Specified',
      companyUrl: '',
      location: 'Not Specified',
      link: link || window.location.href,
      postedDate: 'Not Specified',
      description,
      salary: 'Not Specified',
      experience: 'Not Specified',
      source: 'LinkedIn'
    };
  });

  // Deduplicate results
  const uniqueJobs = [];
  const seenUrls = new Set();
  jobs.forEach(job => {
    if (job.link && !seenUrls.has(job.link)) {
      seenUrls.add(job.link);
      uniqueJobs.push(job);
    }
  });

  console.log(`Jobs Parsed: ${uniqueJobs.length}`);
  return uniqueJobs;
};
