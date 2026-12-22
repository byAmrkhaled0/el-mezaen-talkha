"""Offline homepage DOM regression using Python's standard-library parser."""
from pathlib import Path
from collections import Counter
from html.parser import HTMLParser
import unittest

SOURCE = Path(__file__).resolve().parents[1] / 'index.html'

class Element:
    def __init__(self, tag, attrs, parent=None):
        self.tag=tag; self.attrib=dict(attrs); self.parent=parent; self.children=[]
        if parent: parent.children.append(self)
    def descendants(self):
        for child in self.children:
            yield child
            yield from child.descendants()

class HomeDocument(HTMLParser):
    void={'area','base','br','col','embed','hr','img','input','link','meta','param','source','track','wbr'}
    def __init__(self, source):
        super().__init__(); self.root=Element('#document',()); self.stack=[self.root]; self.feed(source)
    def handle_starttag(self, tag, attrs):
        node=Element(tag,attrs,self.stack[-1])
        if tag not in self.void: self.stack.append(node)
    def handle_startendtag(self, tag, attrs): Element(tag,attrs,self.stack[-1])
    def handle_endtag(self, tag):
        for i in range(len(self.stack)-1,0,-1):
            if self.stack[i].tag==tag: self.stack=self.stack[:i]; return
    def find_id(self, value): return [node for node in self.root.descendants() if node.attrib.get('id')==value]
    def sections(self, predicate=lambda node:True): return [node for node in self.root.descendants() if node.tag=='section' and predicate(node)]

def duplicate_ids(document):
    return sorted(key for key, count in Counter(node.attrib['id'] for node in document.root.descendants() if node.attrib.get('id')).items() if count > 1)

class SectionBalance(HTMLParser):
    def __init__(self):
        super().__init__(); self.open_sections = 0; self.unexpected_close = False
    def handle_starttag(self, tag, attrs):
        if tag == 'section': self.open_sections += 1
    def handle_endtag(self, tag):
        if tag == 'section':
            self.open_sections -= 1
            if self.open_sections < 0: self.unexpected_close = True

class HomepageDomTests(unittest.TestCase):
    def setUp(self):
        self.source = SOURCE.read_text(); self.dom = HomeDocument(self.source)
    def test_every_homepage_id_is_unique(self):
        self.assertEqual(duplicate_ids(self.dom), [])
    def test_regression_detector_rejects_duplicate_ids(self):
        self.assertEqual(duplicate_ids(HomeDocument('<main><div id="homeHairVideos"></div><div id="homeHairVideos"></div></main>')), ['homeHairVideos'])
    def test_single_video_container_has_intended_parent(self):
        nodes = self.dom.find_id('homeHairVideos')
        self.assertEqual(len(nodes), 1)
        self.assertIn('specialized-section', nodes[0].parent.attrib.get('class', '').split())
        self.assertEqual(nodes[0].tag, 'div'); self.assertIn('hair-media-grid', nodes[0].attrib.get('class', '').split())
        self.assertIn('hidden', nodes[0].attrib)
    def test_specialized_and_brand_sections_are_main_siblings(self):
        specialized = self.dom.sections(lambda node:'specialized-section' in node.attrib.get('class','').split())[0]
        brand = self.dom.sections(lambda node:node.attrib.get('class')=='brand-statement')[0]
        self.assertEqual(specialized.parent.tag, 'main')
        self.assertIs(specialized.parent, brand.parent)
        siblings=specialized.parent.children
        self.assertIs(siblings[siblings.index(specialized)+1], brand)
    def test_section_tags_are_balanced(self):
        parser = SectionBalance(); parser.feed(self.source)
        self.assertEqual(parser.open_sections, 0); self.assertFalse(parser.unexpected_close)

if __name__ == '__main__': unittest.main(verbosity=2)
