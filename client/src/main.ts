import ko from '../../lang/ko.json';

declare const __VERSION__: string;

document.title = ko.title;
document.getElementById('title')!.textContent = ko.title;
document.getElementById('version')!.textContent = `${ko.version} ${__VERSION__}`;
