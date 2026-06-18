from collections import namedtuple

import net.detr as detr


def build_detr(opts):
    #print('build detr ...')
    args = namedtuple("Args", opts.keys())(*opts.values())

    backbone = detr.build_backbone(args)
    transformer = detr.build_transformer(args)
    model = detr.DETR(
        backbone,
        transformer,
        num_classes=args.num_classes,
        num_queries=args.num_queries,
        aux_loss=args.aux_loss,
    )
    if args.masks:
        model = detr.DETRsegm(model)

    postprocessors = {'bbox': detr.PostProcess()}
    if args.masks:
        postprocessors['segm'] = detr.PostProcessSegm()

    return model, postprocessors


def build_detr_circle(opts):
    #print('build detr ...')
    args = namedtuple("Args", opts.keys())(*opts.values())

    backbone = detr.build_backbone(args)
    transformer = detr.build_transformer(args)
    model = detr.DETR(
        backbone,
        transformer,
        num_classes=args.num_classes,
        num_queries=args.num_queries,
        aux_loss=args.aux_loss,
        bbox_or_circle=True
    )

    postprocessors = {'circle': detr.PostProcessCircle()}

    return model, postprocessors
