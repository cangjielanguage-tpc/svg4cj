package svg

public interface SVGParser {

    func parseString(str: String): SVGBase

    func setInternalEntitiesEnabled(enable: Bool): SVGParser

    func setExternalFileResolver(fileResolver: SVGExternalFileResolver): SVGParser
}