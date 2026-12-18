/**
 * Prints one table's QR on its own page: a hidden frame holding only the
 * picture and its name, printed once it has loaded, then taken away. The rest
 * of the portal never reaches the printer.
 */
export function printQr(dataUrl: string, label: string, doc: Document = document): void {
  const frame = doc.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.title = label;
  frame.style.position = 'fixed';
  frame.style.width = '0';
  frame.style.height = '0';
  frame.style.border = '0';
  const page = doc.implementation.createHTMLDocument(label);
  const heading = page.createElement('h1');
  heading.textContent = label;
  const picture = page.createElement('img');
  picture.src = dataUrl;
  picture.alt = label;
  page.body.append(heading, picture);
  frame.srcdoc = page.documentElement.outerHTML;
  frame.onload = () => {
    frame.contentWindow?.print();
    frame.remove();
  };
  doc.body.append(frame);
}
