/**
 * Art filters: year and location filter fields for Finsweet CMS Filter (v1).
 *
 * Every project needs a hidden `fs-cmsfilter-field="year"` element for each
 * year it ran, and the grid view also needs the locations from the list view.
 * Webflow can't output either, so this script injects them and builds the year
 * checkboxes before CMS Filter indexes the items.
 *
 * Collections with more than 100 items: Webflow renders at most 100 items per
 * Collection List. Turn on pagination for both lists in Webflow and add
 * Finsweet CMS Load (`fs-cmsload-element="list"`) to them. This script then
 * waits until CMS Load has fetched every page, so the filters cover every item.
 * Pages without CMS Load behave exactly as before.
 */
(function () {
  // DOM Selectors
  const SELECTORS = {
    yearFilterOption: "[data-year-filter-option]",
    listItem: "[data-list-item]",
    gridItem: "[data-grid-item]",
    zeroState: "[data-filter-zero-state]",
    listItemDetails: ".list-item_details-wrapper",
    gridItemTags: ".tag",
    locationField: '[fs-cmsfilter-field="location"]',
    cmsLoadList: "[fs-cmsload-element]",
  };

  // DOM Utilities
  const createElement = (tag, attributes = {}, text = "") => {
    const element = document.createElement(tag);
    Object.entries(attributes).forEach(([key, value]) => {
      element.setAttribute(key, value);
    });
    if (text) element.textContent = text;
    return element;
  };

  const createFragment = (elements) => {
    const fragment = document.createDocumentFragment();
    elements.forEach((element) => fragment.appendChild(element));
    return fragment;
  };

  const domReady = () =>
    new Promise((resolve) => {
      if (document.readyState !== "loading") resolve();
      else document.addEventListener("DOMContentLoaded", resolve, { once: true });
    });

  // Finsweet Attributes (v1) utilities
  const getAttributeScripts = (key) => [
    ...document.querySelectorAll(`script[src*="@finsweet/attributes-${key}@"]`),
  ];

  // A script without fs-attributes-preventload initialises itself on Webflow ready.
  const autoInitializes = (key) =>
    getAttributeScripts(key).some((script) => script.getAttribute("fs-attributes-preventload") !== "true");

  // Resolves true once a Finsweet script has run, false if it isn't on the page.
  // Don't use fsAttributes.push to wait: it only fires after the attribute has
  // initialised, and a callback pushed before the script registers is dropped.
  const whenAttributeLoaded = (key) =>
    new Promise((resolve) => {
      if (window.fsAttributes?.[key]?.init) return resolve(true);

      const scripts = getAttributeScripts(key);
      if (!scripts.length) return resolve(false);

      let failed = 0;
      scripts.forEach((script) => {
        script.addEventListener("load", () => resolve(true), { once: true });
        script.addEventListener("error", () => ++failed === scripts.length && resolve(false), { once: true });
      });
    });

  // CMS Load resolves only after it has fetched and added every paginated page.
  const loadAllItems = async () => {
    if (!document.querySelector(SELECTORS.cmsLoadList)) return;
    if (!(await whenAttributeLoaded("cmsload"))) return;

    const { cmsload } = window.fsAttributes;
    await (autoInitializes("cmsload") ? cmsload.loading : cmsload.init());
  };

  // Items already in the DOM, plus every item held by a CMS list instance.
  // The list instances also hold items CMS Load fetched but hasn't rendered,
  // and items an active filter has taken out of the DOM.
  const getItemElements = () => {
    const elements = new Set(document.querySelectorAll(`${SELECTORS.listItem}, ${SELECTORS.gridItem}`));
    const listInstances = window.fsAttributes?.cmscore?.listInstances?.values() || [];

    for (const listInstance of listInstances) {
      for (const { element } of listInstance.items) {
        if (element.matches(`${SELECTORS.listItem}, ${SELECTORS.gridItem}`)) elements.add(element);
      }
    }

    return [...elements];
  };

  // Year Utilities
  const createYearRange = (start, end) => {
    if (!start || !end) return [];
    const startYear = Number(start);
    const endYear = Number(end);
    if (startYear === endYear) return [String(startYear)];
    return Array.from({ length: endYear - startYear + 1 }, (_, i) => String(startYear + i));
  };

  const createFilterElement = (value, type = "year") =>
    createElement(
      "div",
      {
        "fs-cmsfilter-field": type,
        class: "display-none",
      },
      value
    );

  // Filter operations
  const appendElements = (container, items, type) => {
    if (!container || !items.length) return;
    const elements = items.map((item) => createFilterElement(item, type));
    container.appendChild(createFragment(elements));
  };

  const setYearOptions = (years) => {
    const yearOption = document.querySelector(SELECTORS.yearFilterOption);
    if (!yearOption?.parentElement) return;

    const sortedYears = [...new Set(years)]
      .map(Number)
      .filter((year) => !isNaN(year))
      .sort((a, b) => a - b);

    if (!sortedYears.length) {
      yearOption.remove();
      return;
    }

    const filledYears = createYearRange(String(sortedYears[0]), String(sortedYears[sortedYears.length - 1]));

    const yearElements = filledYears.map((year, index) => {
      const clone = yearOption.cloneNode(true);
      const checkbox = clone.querySelector(".filters1_form-radio1-icon");

      if (checkbox) {
        const checkboxId = `year-checkbox-${index + 1}`;
        checkbox.id = checkbox.name = checkboxId;
        checkbox.dataset.name = `Year Checkbox ${index + 1}`;
      }

      const yearField = clone.querySelector('[fs-cmsfilter-field="year"]');
      if (yearField) yearField.textContent = year;

      return clone;
    });

    yearOption.parentElement.appendChild(createFragment(yearElements));
    yearOption.remove();
  };

  const processGridItem = (gridItem, { years, locations }) => {
    const container = gridItem?.querySelector(SELECTORS.gridItemTags);
    if (!container) return;

    appendElements(container, years, "year");
    appendElements(container, locations, "location");
  };

  const processItems = (elements) => {
    const listItems = elements.filter((element) => element.matches(SELECTORS.listItem));
    const gridItemsBySlug = new Map();
    const years = new Set();

    elements.forEach((element) => {
      const slug = element.getAttribute("data-item-slug");
      if (element.matches(SELECTORS.gridItem) && !gridItemsBySlug.has(slug)) gridItemsBySlug.set(slug, element);
    });

    listItems.forEach((item) => {
      const slug = item.getAttribute("data-item-slug");
      const startYear = item.getAttribute("data-start-year");
      const endYear = item.getAttribute("data-end-year");

      const itemYears = createYearRange(startYear, endYear).filter(Boolean);
      const locationElements = item.querySelectorAll(SELECTORS.locationField);
      const locations = Array.from(locationElements, (el) => el.textContent.trim());

      appendElements(item.querySelector(SELECTORS.listItemDetails), itemYears, "year");
      processGridItem(gridItemsBySlug.get(slug), { years: itemYears, locations });
      itemYears.forEach((year) => years.add(year));
    });

    return Array.from(years);
  };

  const initializeFilters = async () => {
    await domReady();

    const filterLoaded = whenAttributeLoaded("cmsfilter");
    await Promise.all([filterLoaded, loadAllItems()]);

    const listYears = processItems(getItemElements());
    setYearOptions(listYears);

    if (!(await filterLoaded)) return;

    // (Re)initialise so CMS Filter indexes the injected fields and the new year checkboxes.
    const filterInstances = (await window.fsAttributes.cmsfilter.init()) || [];
    const [filterInstance] = filterInstances;
    const zeroStateContainer = document.querySelector(SELECTORS.zeroState);

    if (filterInstance?.listInstance && zeroStateContainer) {
      filterInstance.listInstance.on("renderitems", (renderedItems) => {
        zeroStateContainer.style.display = renderedItems.length ? "none" : "block";
      });
    }
  };

  // Initialize
  initializeFilters();
})();
